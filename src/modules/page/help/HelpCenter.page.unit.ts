import HelpCenterPage from "./HelpCenter.page.vue";
import { createTestAppStoreWithRole, helpTestContent } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoleName } from "@api-server";
import { useAppStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@/modules/data/help/help-content.loader", () => ({
	loadHelpContentModule: vi.fn(async () => helpTestContent()),
}));

describe("HelpCenterPage", () => {
	const setup = async (query: Record<string, string> = {}, role = RoleName.TEACHER) => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		createTestAppStoreWithRole(role);
		const router = createRouterMock();
		injectRouterMock(router);
		await router.push({ path: "/help", query });
		const wrapper = mount(HelpCenterPage, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});
		await flushPromises();
		return { wrapper, router };
	};

	it("should list categories with articles relevant for the user", async () => {
		const { wrapper } = await setup();
		expect(wrapper.find("[data-testid='help-category-raeume']").exists()).toBe(true);
		// admin-only category is hidden for teachers
		expect(wrapper.find("[data-testid='help-category-verwaltung']").exists()).toBe(false);
	});

	it("should show all categories when 'all' is set", async () => {
		const { wrapper } = await setup({ all: "1" });
		expect(wrapper.find("[data-testid='help-category-verwaltung']").exists()).toBe(true);
	});

	it("should show a category whose articles all have pictures as tiles", async () => {
		const { loadHelpContentModule } = await import("@/modules/data/help/help-content.loader");
		const content = helpTestContent();
		content.articles.filter((a) => a.category === "raeume").forEach((a) => (a.image = "/avatar.png"));
		vi.mocked(loadHelpContentModule).mockResolvedValueOnce(content);
		const { wrapper } = await setup();
		const tiles = wrapper.find("[data-testid='help-category-raeume']");
		expect(tiles.classes()).toContain("help-tiles");
		expect(tiles.find("img").attributes("src")).toBe("/avatar.png");
		expect(tiles.find("[data-testid='help-article-link-raeume/raum-anlegen']").text()).toContain("Einen Raum anlegen");
	});

	it("should show the role filter only to logged-in users", async () => {
		const { wrapper } = await setup();
		useAppStore().isLoggedIn = true;
		await flushPromises();
		expect(wrapper.find("[data-testid='help-relevant-switch']").exists()).toBe(true);

		useAppStore().isLoggedIn = false;
		await flushPromises();
		expect(wrapper.find("[data-testid='help-relevant-switch']").exists()).toBe(false);
	});

	it("should show search results for the query from the URL", async () => {
		const { wrapper } = await setup({ q: "raum" });
		await vi.waitFor(() => expect(wrapper.find("[data-testid='help-search-results']").exists()).toBe(true));
		const hits = wrapper.findAll("[data-testid='help-search-hit']");
		expect(hits.length).toBeGreaterThan(0);
		expect(hits[0].text()).toContain("Einen Raum anlegen");
	});

	it("should show an empty state without results and a way back to all articles", async () => {
		const { wrapper } = await setup({ q: "xyzxyz", category: "raeume" });
		await vi.waitFor(() => expect(wrapper.find("[data-testid='help-search-empty']").exists()).toBe(true));
		await wrapper.find("[data-testid='help-search-show-all']").trigger("click");
		await vi.waitFor(() => expect(wrapper.find("[data-testid='help-category-overview']").exists()).toBe(true));
		expect(wrapper.find("[data-testid='help-category-verwaltung']").exists()).toBe(true);
	});
});
