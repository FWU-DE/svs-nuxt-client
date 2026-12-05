/** Heading of an article; the content is cut out of the article HTML on demand (see extractSectionHtml). */
export type HelpSection = {
	/** anchor within the article, "" for the intro before the first heading */
	id: string;
	title: string;
	level: number;
};

/** Article metadata, part of the (small) per-language index. The text is loaded separately. */
export type HelpArticle = {
	/** path below content/help/<locale>/ without ".md", e.g. "raeume/raum-anlegen" */
	id: string;
	title: string;
	description: string;
	category: string;
	/** RoleName values; empty = relevant for everybody */
	roles: string[];
	tags: string[];
	/** context key -> section anchor (null = whole article) */
	context: Record<string, string | null>;
	order: number;
	updated: string | null;
	status: string | null;
	source: Record<string, unknown> | null;
	sections: HelpSection[];
	/** set when the article is not translated and shown in this language instead (e.g. "de") */
	fallbackLocale?: string;
	/** translated automatically (frontmatter `translation: machine`), shown with a hint */
	machineTranslated?: boolean;
	/** URL of the tile picture on the start page (frontmatter `image`), e.g. a role avatar */
	image?: string;
};

export type HelpCategory = {
	id: string;
	title: string;
	description: string;
	icon: string;
	order: number;
	/** set when the category only exists in this language (e.g. "de") */
	fallbackLocale?: string;
};

/** Plain text per article and section, only loaded when somebody searches: articleId -> sectionId -> text */
export type HelpSearchTexts = Record<string, Record<string, string>>;

/**
 * Help content of one language. Loaded in three steps, each only when needed:
 *   1. this index (categories, titles, sections, context keys) – help center or context help opened
 *   2. the search texts – first search
 *   3. the HTML of one article (with its images) – article or context help shown
 */
export type HelpContentSource = {
	locale: string;
	categories: HelpCategory[];
	articles: HelpArticle[];
	/** word somebody types -> words searched as well (`_synonyms.yml`), e.g. "bbb" -> ["BigBlueButton"] */
	synonyms?: Record<string, string[]>;
	loadSearchTexts: () => Promise<HelpSearchTexts>;
	/** sanitized on render via v-dompurify-html; undefined for unknown ids */
	loadArticleHtml: (id: string) => Promise<string | undefined>;
};

export type HelpSearchHit = {
	article: HelpArticle;
	/** best matching section */
	section: HelpSection;
	score: number;
	/** short plain-text excerpt around the first match */
	excerpt: string;
	terms: string[];
};

export type HelpContextEntry = {
	key: string;
	article: HelpArticle;
	/** undefined when the context key points to the whole article */
	section?: HelpSection;
};
