export type HelpSection = {
	/** anchor within the article, "" for the intro before the first heading */
	id: string;
	title: string;
	level: number;
	/** sanitized on render via v-dompurify-html */
	html: string;
	/** plain text, used for search and AI export */
	text: string;
};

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
	html: string;
	sections: HelpSection[];
};

export type HelpCategory = {
	id: string;
	title: string;
	description: string;
	icon: string;
	order: number;
};

export type HelpContent = {
	locale: string;
	categories: HelpCategory[];
	articles: HelpArticle[];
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
