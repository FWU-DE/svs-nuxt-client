import { useHelpCenterStore } from "./help-center.store";
import type { HelpContentSource } from "./types";
import { createTestAppStore, createTestAppStoreWithRole, helpTestContent } from "@@/tests/test-utils";
import { RoleName } from "@api-server";
import { createPinia, setActivePinia } from "pinia";

vi.mock("./help-content.loader", () => ({
	loadHelpContentModule: vi.fn(async (locale: string) => helpTestContent(locale)),
}));

describe("useHelpCenterStore", () => {
	const setup = async (role: RoleName = RoleName.TEACHER) => {
		setActivePinia(createPinia());
		createTestAppStoreWithRole(role);
		const store = useHelpCenterStore();
		await store.ensureLoaded();
		return store;
	};
	const source = (store: ReturnType<typeof useHelpCenterStore>) => store.content as HelpContentSource;

	beforeEach(async () => {
		const { loadHelpContentModule } = await import("./help-content.loader");
		vi.mocked(loadHelpContentModule).mockClear();
	});

	it("should load the index once", async () => {
		const store = await setup();
		const { loadHelpContentModule } = await import("./help-content.loader");
		await store.ensureLoaded();
		expect(loadHelpContentModule).toHaveBeenCalledTimes(1);
		expect(store.articles).toHaveLength(3);
		expect(store.categories.map((c) => c.id)).toEqual(["raeume", "verwaltung"]);
	});

	it("should load the index of the user's language", async () => {
		setActivePinia(createPinia());
		createTestAppStore({ me: { language: "en" as never } });
		const { loadHelpContentModule } = await import("./help-content.loader");
		await useHelpCenterStore().ensureLoaded();
		expect(loadHelpContentModule).toHaveBeenCalledWith("en");
	});

	describe("lazy loading", () => {
		it("should not load search texts or article HTML with the index", async () => {
			const store = await setup();
			expect(source(store).loadSearchTexts).not.toHaveBeenCalled();
			expect(source(store).loadArticleHtml).not.toHaveBeenCalled();
			expect(store.isSearchReady).toBe(false);
			expect(store.search("raum")).toEqual([]);
		});

		it("should load the search texts once on ensureSearch", async () => {
			const store = await setup();
			await Promise.all([store.ensureSearch(), store.ensureSearch()]);
			expect(source(store).loadSearchTexts).toHaveBeenCalledTimes(1);
			expect(store.search("raum")[0].article.id).toBe("raeume/raum-anlegen");
		});

		it("should load the HTML of an article once", async () => {
			const store = await setup();
			expect(store.getArticleHtml("raeume/raum-anlegen")).toBeUndefined();
			await Promise.all([store.loadArticle("raeume/raum-anlegen"), store.loadArticle("raeume/raum-anlegen")]);
			await store.loadArticle("raeume/raum-anlegen");
			expect(source(store).loadArticleHtml).toHaveBeenCalledTimes(1);
			expect(store.getArticleHtml("raeume/raum-anlegen")).toContain("Klicke auf Plus.");
		});

		it("should not try to load unknown articles", async () => {
			const store = await setup();
			await store.loadArticle("gibt/es-nicht");
			expect(source(store).loadArticleHtml).not.toHaveBeenCalled();
		});

		it("should treat ids like 'constructor' as unknown", async () => {
			const store = await setup();
			await store.loadArticle("constructor");
			expect(store.getArticleHtml("constructor")).toBeUndefined();
		});

		it("should remember a failed article load and allow a retry", async () => {
			const store = await setup();
			vi.mocked(source(store).loadArticleHtml).mockRejectedValueOnce(new Error("chunk"));
			await store.loadArticle("raeume/raum-anlegen");
			expect(store.hasArticleError("raeume/raum-anlegen")).toBe(true);
			expect(store.error).toBeNull();

			await store.loadArticle("raeume/raum-anlegen");
			expect(store.hasArticleError("raeume/raum-anlegen")).toBe(false);
			expect(store.getArticleHtml("raeume/raum-anlegen")).toContain("Klicke auf Plus.");
		});

		it("should cut the section of a context entry out of the article", async () => {
			const store = await setup();
			const entry = store.resolve("rooms.create")!;
			expect(store.getEntryHtml(entry)).toBeUndefined();
			await store.loadArticle(entry.article.id);
			expect(store.getEntryHtml(entry)).toBe("<p>Klicke auf Plus.</p>");
		});
	});

	describe("resolve", () => {
		it("should resolve a context key to a whole article", async () => {
			const store = await setup();
			const entry = store.resolve("rooms.overview");
			expect(entry?.article.id).toBe("raeume/raum-anlegen");
			expect(entry?.section).toBeUndefined();
		});

		it("should resolve a context key to a section", async () => {
			const store = await setup();
			expect(store.resolve("rooms.create")?.section?.id).toBe("raum-erstellen");
		});

		it("should resolve an article id with anchor", async () => {
			const store = await setup();
			const entry = store.resolve("raeume/raum-anlegen#raum-erstellen");
			expect(entry?.section?.title).toBe("Raum erstellen");
		});

		it("should return undefined for unknown references", async () => {
			const store = await setup();
			expect(store.resolve("does.not.exist")).toBeUndefined();
		});
	});

	describe("role relevance", () => {
		it("should hide admin articles for teachers when filtering", async () => {
			const store = await setup(RoleName.TEACHER);
			await store.ensureSearch();
			expect(store.getArticlesByCategory("verwaltung", true)).toHaveLength(0);
			expect(store.getArticlesByCategory("verwaltung", false)).toHaveLength(1);
			expect(store.search("passwort", { onlyRelevant: true }).map((h) => h.article.id)).toEqual([
				"erste-schritte/anmelden",
			]);
		});

		it("should show everything to administrators", async () => {
			const store = await setup(RoleName.ADMINISTRATOR);
			expect(store.getArticlesByCategory("raeume", true)).toHaveLength(2);
			expect(store.getArticlesByCategory("verwaltung", true)).toHaveLength(1);
		});
	});

	it("should find related articles by tags", async () => {
		const store = await setup();
		const nutzer = store.getArticle("verwaltung/nutzer")!;
		expect(store.relatedArticles(nutzer).map((a) => a.id)).toEqual(["erste-schritte/anmelden"]);
	});
});
