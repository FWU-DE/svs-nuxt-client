import { extractSectionHtml } from "./help-section";

describe("extractSectionHtml", () => {
	const html = [
		"<p>Intro</p>",
		'<h2 id="erstellen">Erstellen</h2>',
		"<p>A</p>",
		'<h3 id="details">Details</h3>',
		"<p>B</p>",
		'<h2 id="loeschen">Löschen</h2>',
		"<p>C</p>",
	].join("\n");

	it("should return the content of a section without its heading, up to the next h2/h3", () => {
		expect(extractSectionHtml(html, "erstellen")).toBe("<p>A</p>");
		expect(extractSectionHtml(html, "details")).toBe("<p>B</p>");
		expect(extractSectionHtml(html, "loeschen")).toBe("<p>C</p>");
	});

	it("should return the intro for the empty id", () => {
		expect(extractSectionHtml(html, "")).toBe("<p>Intro</p>");
		expect(extractSectionHtml('<h2 id="a">A</h2><p>x</p>', "")).toBe("");
	});

	it("should return an empty string for unknown sections", () => {
		expect(extractSectionHtml(html, "gibt-es-nicht")).toBe("");
	});
});
