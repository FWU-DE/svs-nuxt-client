import { convertConfluenceExport } from "./confluence-import.mjs";
import { loadHelpContent, slugify, validateHelpContent } from "./help-content.mjs";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

describe("help content pipeline", () => {
	describe("repository content", () => {
		// guards the real content in content/help – broken links or context keys fail the unit tests
		it("should be valid", () => {
			const { errors } = validateHelpContent(loadHelpContent());
			expect(errors).toEqual([]);
		});

		it("should define the context keys used in the code", () => {
			const content = loadHelpContent();
			const keys = content.articles.flatMap((a: { context: Record<string, unknown> }) => Object.keys(a.context));
			expect(keys).toEqual(expect.arrayContaining(["rooms.overview", "room.members.roles"]));
		});
	});

	describe("slugify", () => {
		it("should create German friendly anchors", () => {
			expect(slugify("Räume & Größe anlegen")).toBe("raeume-groesse-anlegen");
		});
	});

	describe("Markdown parsing", () => {
		// hand-written sample articles covering all Markdown features
		const content = loadHelpContent({ contentDir: join(__dirname, "__fixtures__/content") });
		const article = (id: string) => content.articles.find((a: { id: string }) => a.id === id);

		it("should split articles into sections with stable anchors", () => {
			expect(article("erste-schritte/anmelden").sections.map((s: { id: string }) => s.id)).toContain("schul-login");
		});

		it("should resolve snippets and render callouts", () => {
			const html = article("raeume/mitglieder-verwalten").html;
			expect(html).toContain('class="help-callout help-callout--important"');
			expect(html).not.toContain("include:");
		});

		it("should rewrite relative Markdown links to help routes", () => {
			expect(article("erste-schritte/passwort-zuruecksetzen").html).toContain(
				'href="/help/articles/verwaltung/nutzer-verwalten#passwort-zuruecksetzen"'
			);
		});

		it("should collect referenced images as assets", () => {
			const raum = article("raeume/raum-anlegen");
			expect(raum.assets).toHaveLength(1);
			expect(raum.html).toContain('src="@help-asset:assets/raum-erstellen.svg"');
		});
	});

	describe("Confluence import", () => {
		let dir: string;
		beforeEach(() => {
			dir = mkdtempSync(join(tmpdir(), "help-import-"));
		});
		afterEach(() => rmSync(dir, { recursive: true, force: true }));

		it("should convert an HTML space export into valid help content", () => {
			const outDir = join(dir, "de");
			const result = convertConfluenceExport({
				exportDir: join(__dirname, "__fixtures__/confluence-export"),
				outDir,
				date: "2026-01-01",
			});

			expect(result.written).toBe(2);
			const md = readFileSync(join(outDir, "lernen-im-team/teams-erstellen.md"), "utf8");
			expect(md).toContain("title: Teams erstellen");
			expect(md).toContain('pageId: "1002"');
			expect(md).toContain("## Team anlegen");
			expect(md).toContain("> [!WARNING]");
			expect(md).toContain("| Rolle | Darf |");
			expect(md).toContain("### Was ist ein Team?");
			expect(md).toContain("](../assets/1002/screenshot.png)");
			expect(md).not.toContain("Inhaltsverzeichnis");

			const overview = readFileSync(join(outDir, "lernen-im-team/uebersicht.md"), "utf8");
			expect(overview).toContain("[Teams erstellen](teams-erstellen.md)");

			const { errors } = validateHelpContent(loadHelpContent({ contentDir: dir }));
			expect(errors).toEqual([]);
		});
	});
});

describe("decodeTinyLink", () => {
	it("should decode Confluence short links to page ids", async () => {
		const { decodeTinyLink } = await import("./confluence-import.mjs");
		expect(decodeTinyLink("VoAkE")).toBe("270827606");
		expect(decodeTinyLink("6gthFg")).toBe("375458794");
	});
});
