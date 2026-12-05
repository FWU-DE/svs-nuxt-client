import HelpArticlePage from "./HelpArticle.page.vue";
import { createTestAppStore, helpTestContent } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@/modules/data/help/help-content.loader", () => ({
	loadHelpContentModule: vi.fn(async () => helpTestContent()),
}));

describe("HelpArticlePage", () => {
	const setup = async (articleId: string) => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		createTestAppStore();
		injectRouterMock(createRouterMock());
		const wrapper = mount(HelpArticlePage, {
			props: { articleId },
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: { HelpArticleContent: { template: "<div data-testid='content'>{{ html }}</div>", props: ["html"] } },
			},
		});
		await flushPromises();
		return wrapper;
	};

	it("should render title, content and table of contents", async () => {
		const wrapper = await setup("raeume/raum-anlegen");
		expect(wrapper.find("[data-testid='help-article-title']").text()).toBe("Einen Raum anlegen");
		expect(wrapper.find("[data-testid='content']").text()).toContain("Klicke auf Plus.");
		expect(wrapper.find("[data-testid='help-article-toc']").exists()).toBe(false); // only one heading
	});

	it("should show the description unless the article starts with it", async () => {
		const shown = await setup("raeume/raum-anlegen");
		expect(shown.find("[data-testid='help-article-description']").text()).toBe("So erstellst du einen Raum.");

		const { loadHelpContentModule } = await import("@/modules/data/help/help-content.loader");
		const content = helpTestContent();
		content.loadArticleHtml = vi.fn(async () => "<p>So erstellst du einen <em>Raum</em>.</p>");
		vi.mocked(loadHelpContentModule).mockResolvedValueOnce(content);
		const repeated = await setup("raeume/raum-anlegen");
		await vi.waitFor(() => expect(repeated.find("[data-testid='content']").text()).toContain("So erstellst"));
		expect(repeated.find("[data-testid='help-article-description']").exists()).toBe(false);
	});

	it("should show related articles", async () => {
		const wrapper = await setup("verwaltung/nutzer");
		expect(wrapper.find("[data-testid='help-article-related']").text()).toContain("Anmelden");
	});

	it("should mark untranslated articles shown in the default language", async () => {
		const { loadHelpContentModule } = await import("@/modules/data/help/help-content.loader");
		const content = helpTestContent("en");
		content.articles[0].fallbackLocale = "de";
		vi.mocked(loadHelpContentModule).mockResolvedValueOnce(content);

		const wrapper = await setup("raeume/raum-anlegen");
		expect(wrapper.find("[data-testid='help-article-fallback']").exists()).toBe(true);
		expect(wrapper.find("[data-testid='help-article-title']").attributes("lang")).toBe("de");
	});

	it("should show a hint for machine translations", async () => {
		const { loadHelpContentModule } = await import("@/modules/data/help/help-content.loader");
		const content = helpTestContent("en");
		content.articles[0].machineTranslated = true;
		vi.mocked(loadHelpContentModule).mockResolvedValueOnce(content);

		const wrapper = await setup("raeume/raum-anlegen");
		expect(wrapper.find("[data-testid='help-article-machine-translated']").exists()).toBe(true);
		expect(wrapper.find("[data-testid='help-article-fallback']").exists()).toBe(false);
	});

	it("should not show the fallback hint for translated articles", async () => {
		const wrapper = await setup("raeume/raum-anlegen");
		expect(wrapper.find("[data-testid='help-article-fallback']").exists()).toBe(false);
		expect(wrapper.find("[data-testid='help-article-machine-translated']").exists()).toBe(false);
		expect(wrapper.find("[data-testid='help-article-title']").attributes("lang")).toBeUndefined();
	});

	it("should show a not-found state for unknown ids", async () => {
		const wrapper = await setup("gibt/es-nicht");
		expect(wrapper.find("[data-testid='help-article-not-found']").exists()).toBe(true);
	});
});
