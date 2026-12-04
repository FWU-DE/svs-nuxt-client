/**
 * Cuts the content of one section out of the article HTML: everything after the section's heading up to the
 * next h2/h3 (same split as at build time). "" returns the intro before the first heading.
 */
export const extractSectionHtml = (articleHtml: string, sectionId: string): string => {
	const parts = articleHtml.split(/(?=<h[23] id=")/);
	if (sectionId === "") return /^<h[23] id="/.test(parts[0] ?? "") ? "" : (parts[0] ?? "").trim();
	const part = parts.find((p) => p.startsWith(`<h2 id="${sectionId}"`) || p.startsWith(`<h3 id="${sectionId}"`));
	return part ? part.replace(/^<h[23][^>]*>[\s\S]*?<\/h[23]>\n?/, "").trim() : "";
};
