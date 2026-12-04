import { useHelpCenterStore } from "./help-center.store";
import { createTestAppStoreWithRole, helpTestContent } from "@@/tests/test-utils";
import { RoleName } from "@api-server";
import { createPinia, setActivePinia } from "pinia";

vi.mock("./help-content.loader", () => ({
	loadHelpContentModule: vi.fn(async () => helpTestContent()),
}));

describe("useHelpCenterStore", () => {
	const setup = async (role: RoleName = RoleName.TEACHER) => {
		setActivePinia(createPinia());
		createTestAppStoreWithRole(role);
		const store = useHelpCenterStore();
		await store.ensureLoaded();
		return store;
	};

	it("should load content once", async () => {
		const store = await setup();
		const { loadHelpContentModule } = await import("./help-content.loader");
		await store.ensureLoaded();
		expect(loadHelpContentModule).toHaveBeenCalledTimes(1);
		expect(store.articles).toHaveLength(3);
		expect(store.categories.map((c) => c.id)).toEqual(["raeume", "verwaltung"]);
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
