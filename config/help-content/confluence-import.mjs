#!/usr/bin/env node
/* eslint-disable no-console -- CLI script */
// @ts-check
/**
 * Converts a Confluence (Server / Data Center) HTML space export into help center Markdown.
 *
 *   npm run help:import -- --export ./confluence-export/SPACE --out content/help/de [--dry-run]
 *                          [--base-url https://docs.dbildungscloud.de] [--overwrite]
 *
 * What it does
 *   - one Markdown file per Confluence page, folder = top-level page below the space home (category)
 *   - frontmatter with title, description, category, source (page id, breadcrumb) and status "importiert"
 *   - info/tip/note/warning macros  -> callouts (> [!NOTE] …)
 *   - expand macros                 -> sub-headings
 *   - attachments/images            -> content/help/<locale>/assets/<pageId>/…
 *   - links between pages           -> relative Markdown links (validated by `npm run help:validate`)
 *   - writes import-report.md with everything that needs manual attention
 *
 * Existing files are not overwritten unless --overwrite is given, so curated articles stay safe.
 */
import { slugify } from "./help-content.mjs";
import { JSDOM } from "jsdom";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import TurndownService from "turndown";
// @ts-expect-error no types available
import { gfm } from "turndown-plugin-gfm";
import { stringify as toYaml } from "yaml";

const CALLOUTS = {
	information: "NOTE",
	info: "NOTE",
	tip: "TIP",
	note: "WARNING",
	warning: "CAUTION",
};

/** "Räume-anlegen_12345.html" / "12345.html" -> "12345" */
const pageIdFromFile = (/** @type {string} */ file) =>
	/(?:_|^)(\d+)\.html$/.exec(basename(file))?.[1] ?? basename(file, ".html");

/**
 * @param {Document} doc
 */
const readPageMeta = (doc) => {
	const rawTitle = doc.querySelector("#title-text")?.textContent?.trim() ?? doc.title ?? "";
	// "Space Name : Page title"
	const title = rawTitle.includes(" : ") ? rawTitle.split(" : ").slice(1).join(" : ").trim() : rawTitle;
	const breadcrumbs = [...doc.querySelectorAll("#breadcrumbs li a")].map((a) => ({
		title: a.textContent?.trim() ?? "",
		href: a.getAttribute("href") ?? "",
	}));
	return { title, breadcrumbs };
};

/**
 * @param {{ exportDir: string, outDir: string, baseUrl?: string, dryRun?: boolean, overwrite?: boolean, date?: string }} options
 */
export const convertConfluenceExport = ({
	exportDir,
	outDir,
	baseUrl = "",
	dryRun = false,
	overwrite = false,
	date,
}) => {
	exportDir = resolve(exportDir);
	outDir = resolve(outDir);
	const today = date ?? new Date().toISOString().slice(0, 10);
	/** @type {string[]} */
	const report = [];

	const files = readdirSync(exportDir).filter((f) => f.endsWith(".html") && f !== "index.html");

	// 1st pass: metadata + target paths, so links between pages can be resolved
	const pages = files.map((file) => {
		const html = readFileSync(join(exportDir, file), "utf8");
		const doc = new JSDOM(html).window.document;
		const { title, breadcrumbs } = readPageMeta(doc);
		// breadcrumbs[0] is the space home (index.html); the next entry is the category
		const ancestors = breadcrumbs.filter((b) => b.href !== "index.html");
		const categoryTitle = ancestors[0]?.title ?? title;
		return {
			file,
			doc,
			title,
			pageId: pageIdFromFile(file),
			ancestors,
			categoryTitle,
			category: slugify(categoryTitle),
		};
	});

	/** @type {Map<string, string>} file -> article id */
	const idByFile = new Map();
	const usedIds = new Set();
	for (const page of pages) {
		let id = `${page.category}/${slugify(page.title) || page.pageId}`;
		if (page.ancestors.length === 0) id = `${page.category}/uebersicht`;
		for (let i = 2; usedIds.has(id); i++) id = `${page.category}/${slugify(page.title)}-${i}`;
		usedIds.add(id);
		idByFile.set(page.file, id);
	}

	const turndown = new TurndownService({
		headingStyle: "atx",
		bulletListMarker: "-",
		codeBlockStyle: "fenced",
		emDelimiter: "*",
	});
	turndown.use(gfm);
	turndown.keep(["details", "summary"]);

	/** @type {Record<string, string>} */
	const categories = {};
	let written = 0;

	for (const page of pages) {
		const id = /** @type {string} */ (idByFile.get(page.file));
		const target = join(outDir, `${id}.md`);
		const main = page.doc.querySelector("#main-content");
		categories[page.category] = page.categoryTitle;
		if (!main) {
			report.push(`- **${page.title}** (${page.file}): kein \`#main-content\` gefunden – übersprungen`);
			continue;
		}

		// --- clean up Confluence specifics -------------------------------------------------
		main
			.querySelectorAll(
				"script, style, .toc-macro, .plugin_pagetree, .confluence-embedded-file-wrapper .confluence-embedded-file-icon"
			)
			.forEach((el) => el.remove());
		main
			.querySelectorAll("img.emoticon")
			.forEach((img) => img.replaceWith(page.doc.createTextNode(img.getAttribute("alt") ?? "")));

		main.querySelectorAll(".confluence-information-macro").forEach((macro) => {
			const kind = [...macro.classList]
				.map((c) => c.replace("confluence-information-macro-", ""))
				.find((c) => c in CALLOUTS);
			const type = CALLOUTS[/** @type {keyof typeof CALLOUTS} */ (kind ?? "information")];
			const quote = page.doc.createElement("blockquote");
			const marker = page.doc.createElement("p");
			marker.textContent = `[!${type}]`;
			quote.append(marker);
			const heading = macro.querySelector(".title");
			if (heading?.textContent?.trim()) {
				const strong = page.doc.createElement("p");
				strong.innerHTML = `<strong>${heading.textContent.trim()}</strong>`;
				quote.append(strong);
			}
			const body = macro.querySelector(".confluence-information-macro-body") ?? macro;
			quote.append(...body.childNodes);
			macro.replaceWith(quote);
		});

		// Confluence content may use h1 -> shift so that the page title stays the only h1
		if (main.querySelector("h1")) {
			for (let level = 5; level >= 1; level--) {
				main.querySelectorAll(`h${level}`).forEach((h) => {
					const next = page.doc.createElement(`h${level + 1}`);
					next.innerHTML = h.innerHTML;
					h.replaceWith(next);
				});
			}
		}

		main.querySelectorAll(".expand-container").forEach((expand) => {
			const title = expand.querySelector(".expand-control-text")?.textContent?.trim() ?? "Details";
			const section = page.doc.createElement("div");
			const h = page.doc.createElement("h3");
			h.textContent = title;
			section.append(h, ...(expand.querySelector(".expand-content")?.childNodes ?? []));
			expand.replaceWith(section);
		});

		// tables need a header row for GFM
		main.querySelectorAll("table").forEach((table) => {
			const first = table.querySelector("tr");
			if (first && !first.querySelector("th")) {
				first.querySelectorAll("td").forEach((td) => {
					const th = page.doc.createElement("th");
					th.innerHTML = td.innerHTML;
					td.replaceWith(th);
				});
			}
			if (table.querySelector("[colspan], [rowspan], table")) {
				report.push(
					`- **${page.title}** → \`${id}.md\`: Tabelle mit verbundenen Zellen/Verschachtelung – bitte prüfen`
				);
			}
		});

		// images & attachments
		main.querySelectorAll("img").forEach((img) => {
			const src = img.getAttribute("src") ?? "";
			if (/^https?:/.test(src)) return;
			const file = join(exportDir, decodeURIComponent(src.split("?")[0]));
			if (!existsSync(file)) {
				report.push(`- **${page.title}**: Bild fehlt im Export: \`${src}\``);
				img.remove();
				return;
			}
			const assetRel = join("assets", page.pageId, basename(file));
			if (!dryRun) {
				mkdirSync(dirname(join(outDir, assetRel)), { recursive: true });
				copyFileSync(file, join(outDir, assetRel));
			}
			img.setAttribute("src", relative(dirname(target), join(outDir, assetRel)).split("\\").join("/"));
			if (!img.getAttribute("alt"))
				report.push(`- **${page.title}**: Bild ohne Alternativtext (${basename(file)}) – bitte ergänzen`);
		});

		// links
		main.querySelectorAll("a[href]").forEach((a) => {
			const href = a.getAttribute("href") ?? "";
			const [path, hash] = href.split("#");
			if (!path || /^(https?:|mailto:)/.test(path)) return;
			const linked = idByFile.get(basename(path));
			if (linked) {
				a.setAttribute(
					"href",
					`${relative(dirname(id), linked).split("\\").join("/") || basename(linked)}.md${hash ? `#${slugify(hash)}` : ""}`
				);
			} else if (path.startsWith("attachments/")) {
				const file = join(exportDir, decodeURIComponent(path));
				if (existsSync(file)) {
					const assetRel = join("assets", page.pageId, basename(file));
					if (!dryRun) {
						mkdirSync(dirname(join(outDir, assetRel)), { recursive: true });
						copyFileSync(file, join(outDir, assetRel));
					}
					a.setAttribute("href", relative(dirname(target), join(outDir, assetRel)).split("\\").join("/"));
				}
			} else if (path.startsWith("/") && baseUrl) {
				a.setAttribute("href", `${baseUrl}${href}`);
				report.push(`- **${page.title}**: Link auf Confluence außerhalb des Exports: \`${href}\``);
			} else {
				report.push(`- **${page.title}**: nicht auflösbarer Link \`${href}\``);
			}
		});

		const markdown = turndown
			.turndown(main.innerHTML)
			// turndown escapes the callout marker and leaves an empty quote line behind it
			.replace(/^> \\\[!(\w+)\\\]\n>\s*\n/gm, "> [!$1]\n")
			.replace(/^(\s*)(\d+\.|-) {2,}/gm, "$1$2 ")
			.replace(/\n{3,}/g, "\n\n")
			.trim();
		const firstParagraph = markdown.split("\n\n").find((p) => /^[A-Za-zÄÖÜäöü0-9*]/.test(p)) ?? "";
		const description = firstParagraph
			.replace(/[*_[\]]|\(.*?\)/g, "")
			.replace(/\s+/g, " ")
			.slice(0, 160)
			.trim();

		const frontmatter = {
			title: page.title,
			description,
			category: page.category,
			roles: [],
			tags: [],
			status: "importiert",
			updated: today,
			source: {
				system: "confluence",
				pageId: page.pageId,
				path: page.ancestors.map((a) => a.title),
				...(baseUrl ? { url: `${baseUrl}/pages/viewpage.action?pageId=${page.pageId}` } : {}),
			},
		};
		const output = `---\n${toYaml(frontmatter, { flowCollectionPadding: false }).trim()}\n---\n\n${markdown}\n`;

		if (existsSync(target) && !overwrite) {
			report.push(`- **${page.title}**: \`${id}.md\` existiert bereits – nicht überschrieben (\`--overwrite\`)`);
			continue;
		}
		if (!dryRun) {
			mkdirSync(dirname(target), { recursive: true });
			writeFileSync(target, output);
		}
		written++;
	}

	// add new categories to _categories.yml (existing ones stay untouched)
	const categoriesFile = join(outDir, "_categories.yml");
	const existing = existsSync(categoriesFile) ? readFileSync(categoriesFile, "utf8") : "";
	const missing = Object.entries(categories).filter(([id]) => !new RegExp(`^${id}:`, "m").test(existing));
	if (missing.length && !dryRun) {
		const block = missing
			.map(([id, title]) => `${id}:\n  title: ${JSON.stringify(title)}\n  description: ""\n  icon: help\n`)
			.join("");
		writeFileSync(categoriesFile, `${existing}${existing && !existing.endsWith("\n") ? "\n" : ""}${block}`);
	}

	const summary = `${pages.length} Seiten gelesen, ${written} Artikel geschrieben, ${missing.length} neue Kategorien, ${report.length} Hinweise`;
	const reportText = `# Confluence-Import ${today}\n\n${summary}\n\n${report.join("\n")}\n`;
	if (!dryRun) writeFileSync(join(outDir, "..", `import-report-${today}.md`), reportText);
	return { summary, report, written, ids: [...idByFile.values()] };
};

// --- CLI ---------------------------------------------------------------------------------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const arg = (/** @type {string} */ name) => {
		const i = process.argv.indexOf(`--${name}`);
		return i > -1 ? process.argv[i + 1] : undefined;
	};
	const exportDir = arg("export");
	if (!exportDir) {
		console.error(
			"Aufruf: npm run help:import -- --export <confluence-html-export> [--out content/help/de] [--base-url URL] [--dry-run] [--overwrite]"
		);
		process.exit(1);
	}
	const result = convertConfluenceExport({
		exportDir,
		outDir: arg("out") ?? "content/help/de",
		baseUrl: arg("base-url"),
		dryRun: process.argv.includes("--dry-run"),
		overwrite: process.argv.includes("--overwrite"),
	});
	console.log(result.summary);
	result.report.slice(0, 20).forEach((line) => console.log(line));
	if (result.report.length > 20) console.log(`… vollständige Liste in content/help/import-report-*.md`);
}
