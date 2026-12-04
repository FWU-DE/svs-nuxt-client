import { DEFAULT_CONTENT_DIR, loadHelpContent, validateHelpContent } from "../help-content/help-content.mjs";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const VIRTUAL_ID = "virtual:help-content";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

type ParsedArticle = {
	id: string;
	html: string;
	assets: string[];
	sections: { html: string }[];
	[key: string]: unknown;
};

/**
 * Turns the Markdown help content (content/help/<locale>/**) into the virtual module
 * `virtual:help-content`, which the help center loads lazily (own chunk).
 *
 * - images referenced from Markdown are imported, so Vite bundles them with hashed names
 * - in dev mode, changes to the content trigger a reload and validation problems are logged
 */
export const HelpContent = (options: { contentDir?: string; locale?: string } = {}): Plugin => {
	const contentDir: string = options.contentDir ?? DEFAULT_CONTENT_DIR;
	const locale = options.locale ?? "de";

	const generateModule = () => {
		const content = loadHelpContent({ contentDir, locale });
		const assetFiles = [...new Set<string>(content.articles.flatMap((a: ParsedArticle) => a.assets))];
		const localeDir = join(contentDir, locale);

		const imports = assetFiles.map((file, i) => `import asset${i} from ${JSON.stringify(`${file}?url`)};`);
		const assetMap = assetFiles.map(
			(file, i) =>
				`${JSON.stringify(
					file
						.slice(localeDir.length + 1)
						.split("\\")
						.join("/")
				)}: asset${i}`
		);

		const clientData = {
			locale,
			categories: content.categories,
			// only what the browser needs (no file paths, no build diagnostics)
			articles: content.articles.map((a: ParsedArticle) => ({
				id: a.id,
				title: a.title,
				description: a.description,
				category: a.category,
				roles: a.roles,
				tags: a.tags,
				context: a.context,
				order: a.order,
				updated: a.updated,
				status: a.status,
				source: a.source,
				html: a.html,
				sections: a.sections,
			})),
		};

		return [
			...imports,
			`const assets = {${assetMap.join(",")}};`,
			`const resolveAssets = (html) => html.replace(/@help-asset:([^"\\s]+)/g, (m, p) => assets[p] ?? m);`,
			`const content = ${JSON.stringify(clientData)};`,
			`for (const a of content.articles) { a.html = resolveAssets(a.html); a.sections.forEach((s) => (s.html = resolveAssets(s.html))); }`,
			`export default content;`,
		].join("\n");
	};

	let isServe = false;

	return {
		name: "help-content",
		configResolved(config) {
			isServe = config.command === "serve";
		},
		resolveId(id) {
			return id === VIRTUAL_ID ? RESOLVED_ID : undefined;
		},
		load(id) {
			if (id !== RESOLVED_ID) return;
			// rebuild when content changes in `vite build --watch` (the dev server uses the watcher below)
			if (!isServe) {
				for (const file of readdirSync(join(contentDir, locale), { recursive: true, encoding: "utf8" })) {
					if (/\.(md|ya?ml)$/.test(file)) this.addWatchFile(join(contentDir, locale, file));
				}
			}
			return generateModule();
		},
		configureServer(server) {
			const report = () => {
				const { errors, warnings } = validateHelpContent(loadHelpContent({ contentDir, locale }));
				[...errors, ...warnings].forEach((msg: string) => server.config.logger.warn(`[help-content] ${msg}`));
			};
			report();
			server.watcher.add(contentDir);
			const onChange = (file: string) => {
				if (!file.startsWith(contentDir)) return;
				const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
				if (mod) server.moduleGraph.invalidateModule(mod);
				report();
				server.ws.send({ type: "full-reload" });
			};
			server.watcher.on("change", onChange);
			server.watcher.on("add", onChange);
			server.watcher.on("unlink", onChange);
		},
	};
};
