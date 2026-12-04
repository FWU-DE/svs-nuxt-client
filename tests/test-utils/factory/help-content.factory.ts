import type { HelpArticle, HelpContent } from "@data-help";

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
	html: '<p>Intro</p><h2 id="raum-erstellen">Raum erstellen</h2><p>Klicke auf Plus.</p>',
	sections: [
		{ id: "", title: "", level: 1, html: "<p>Intro</p>", text: "Intro" },
		{
			id: "raum-erstellen",
			title: "Raum erstellen",
			level: 2,
			html: "<p>Klicke auf Plus.</p>",
			text: "Klicke auf Plus.",
		},
	],
	...overrides,
});

export const helpTestContent = (): HelpContent => ({
	locale: "de",
	categories: [
		{ id: "raeume", title: "Räume", description: "", icon: "room", order: 0 },
		{ id: "verwaltung", title: "Verwaltung", description: "", icon: "admin", order: 1 },
	],
	articles: [
		helpArticle(),
		helpArticle({
			id: "verwaltung/nutzer",
			title: "Nutzer verwalten",
			category: "verwaltung",
			roles: ["administrator"],
			tags: ["nutzer", "passwort"],
			context: { "administration.students": null },
			html: "<p>Passwort zurücksetzen für Schüler</p>",
			sections: [{ id: "", title: "", level: 1, html: "<p>Passwort</p>", text: "Passwort zurücksetzen für Schüler" }],
		}),
		helpArticle({
			id: "erste-schritte/anmelden",
			title: "Anmelden",
			category: "raeume",
			roles: [],
			tags: ["login", "passwort"],
			context: {},
			sections: [{ id: "", title: "", level: 1, html: "<p>Login</p>", text: "Mit Passwort anmelden" }],
		}),
	],
});
