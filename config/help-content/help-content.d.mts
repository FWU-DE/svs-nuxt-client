export const DEFAULT_CONTENT_DIR: string;
export const DEFAULT_LOCALE: string;
export const ARTICLE_ROUTE_PREFIX: string;
export function slugify(text: string): string;
export function htmlToText(html: string): string;
export function loadHelpContent(options?: { contentDir?: string; locale?: string }): {
	locale: string;
	localeDir: string;
	categories: { id: string; title: string; description: string; icon: string; order: number }[];
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	articles: any[];
	/** word -> additional search words, from `_synonyms.yml` */
	synonyms: Record<string, string[]>;
	synonymProblems: string[];
};
export function readSynonyms(localeDir: string, problems?: string[]): Record<string, string[]>;
export function validateHelpContent(
	content: ReturnType<typeof loadHelpContent>,
	fallback?: ReturnType<typeof loadHelpContent>
): {
	errors: string[];
	warnings: string[];
};
export function findLocales(contentDir?: string): string[];
