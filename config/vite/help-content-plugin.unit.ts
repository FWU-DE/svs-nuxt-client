import { createHelpContentModules, findLocales } from "./help-content-plugin";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("help content plugin", () => {
	let dir: string;
	const write = (path: string, content: string) => {
		mkdirSync(join(dir, path, ".."), { recursive: true });
		writeFileSync(join(dir, path), content);
	};

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "help-plugin-"));
		for (const locale of ["de", "en"]) {
			write(`${locale}/_categories.yml`, "raeume:\n  title: Räume\n");
			write(
				`${locale}/raeume/a.md`,
				"---\ntitle: A\ncontext:\n  rooms.overview: ~\n---\n\nIntro\n\n## Schritt\n\n![Bild](../assets/a.png)\n"
			);
			write(`${locale}/raeume/b.md`, "---\ntitle: B\n---\n\nText B\n");
			write(`${locale}/assets/a.png`, "png");
		}
		mkdirSync(join(dir, "_drafts")); // no _categories.yml -> not a language
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it("should find the languages", () => {
		expect(findLocales(dir)).toEqual(["de", "en"]);
	});

	it("should load every language lazily", () => {
		const root = createHelpContentModules(dir).load("\0virtual:help-content")!;
		expect(root).toContain('export const defaultLocale = "de"');
		expect(root).toContain('"en": () => import("virtual:help-content/en")');
	});

	it("should keep texts and images out of the index", () => {
		const index = createHelpContentModules(dir).load("\0virtual:help-content/de")!;
		expect(index).toContain('"title":"A"');
		expect(index).toContain('"rooms.overview":null');
		expect(index).not.toContain("Text B");
		expect(index).not.toContain("a.png");
		expect(index).toContain('import("virtual:help-content/de/search")');
		expect(index).toContain('"raeume/a": () => import("virtual:help-content/de/article/raeume/a")');
	});

	it("should put the plain texts into the search module", () => {
		const search = createHelpContentModules(dir).load("\0virtual:help-content/de/search")!;
		expect(search).toContain('"raeume/b":{"":"Text B"}');
		expect(search).not.toContain("<p>");
	});

	it("should import only the images of the article in its module", () => {
		const modules = createHelpContentModules(dir);
		const a = modules.load("\0virtual:help-content/de/article/raeume/a")!;
		const b = modules.load("\0virtual:help-content/de/article/raeume/b")!;
		expect(a).toContain(`import asset0 from ${JSON.stringify(`${join(dir, "de/assets/a.png")}?url`)}`);
		expect(a).toContain("@help-asset:");
		expect(b).not.toContain("import ");
		expect(b).toContain("Text B");
	});

	it("should ignore other modules", () => {
		expect(createHelpContentModules(dir).load("/src/main.ts")).toBeUndefined();
	});
});
