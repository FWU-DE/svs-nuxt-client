import type { HelpArticle, HelpContentSource, HelpSearchTexts } from "@data-help";

export const helpArticle = (overrides: Partial<HelpArticle> = {}): HelpArticle => ({
	id: "raeume/raum-anlegen",
	title: "Einen Raum anlegen",
	description: "So erstellst du einen Raum.",
	category: "raeume",
	roles: ["teacher"],
	tags: ["raum", "anlegen"],
	context: { "rooms.overview": null, "rooms.create": "raum-erstellen" },
	order: 1,
	updated: "2026-12-01",
	status: null,
	source: null,
	sections: [
		{ id: "", title: "", level: 1 },
		{ id: "raum-erstellen", title: "Raum erstellen", level: 2 },
	],
	...overrides,
});

export const helpTestArticles = (): HelpArticle[] => [
	helpArticle(),
	helpArticle({
		id: "verwaltung/nutzer",
		title: "Nutzer verwalten",
		category: "verwaltung",
		roles: ["administrator"],
		tags: ["nutzer", "passwort"],
		context: { "administration.students": null },
		sections: [{ id: "", title: "", level: 1 }],
	}),
	helpArticle({
		id: "erste-schritte/anmelden",
		title: "Anmelden",
		category: "raeume",
		roles: [],
		tags: ["login", "passwort"],
		context: {},
		sections: [{ id: "", title: "", level: 1 }],
	}),
];

export const helpTestTexts = (): HelpSearchTexts => ({
	"raeume/raum-anlegen": { "": "Intro", "raum-erstellen": "Klicke auf Plus." },
	"verwaltung/nutzer": { "": "Passwort zurücksetzen für Schüler" },
	"erste-schritte/anmelden": { "": "Mit Passwort anmelden" },
});

export const helpTestHtml: Record<string, string> = {
	"raeume/raum-anlegen": '<p>Intro</p>\n<h2 id="raum-erstellen">Raum erstellen</h2>\n<p>Klicke auf Plus.</p>',
	"verwaltung/nutzer": "<p>Passwort zurücksetzen für Schüler</p>",
	"erste-schritte/anmelden": "<p>Mit Passwort anmelden</p>",
};

/** what the loader returns for one language; texts and HTML are loaded lazily like in the app */
export const helpTestContent = (locale = "de"): HelpContentSource => ({
	locale,
	categories: [
		{ id: "raeume", title: "Räume", description: "", icon: "room", order: 0 },
		{ id: "verwaltung", title: "Verwaltung", description: "", icon: "admin", order: 1 },
	],
	articles: helpTestArticles(),
	loadSearchTexts: vi.fn(async () => helpTestTexts()),
	loadArticleHtml: vi.fn(async (id: string) => helpTestHtml[id]),
});
