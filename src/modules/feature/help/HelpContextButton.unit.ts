import HelpContextButton from "./HelpContextButton.vue";
import { createTestAppStore, helpTestContent } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@/modules/data/help/help-content.loader", () => ({
	loadHelpContentModule: vi.fn(async () => helpTestContent()),
}));

describe("HelpContextButton", () => {
	const setup = async (helpRef: string) => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		createTestAppStore();
		injectRouterMock(createRouterMock());
		const wrapper = mount(HelpContextButton, {
			attachTo: document.body,
			props: { helpRef },
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: { HelpArticleContent: { template: "<div data-testid='content'>{{ html }}</div>", props: ["html"] } },
			},
		});
		await flushPromises();
		return wrapper;
	};

	it("should show the section of a context key in a dialog", async () => {
		const wrapper = await setup("rooms.create");
		await wrapper.find("[data-testid='help-context-button']").trigger("click");
		await flushPromises();

		const dialog = document.body.querySelector("[data-testid='help-context-dialog']");
		expect(dialog?.textContent).toContain("Raum erstellen");
		expect(dialog?.textContent).toContain("Klicke auf Plus.");
		wrapper.unmount();
	});

	it("should link to the full article with anchor", async () => {
		const wrapper = await setup("rooms.create");
		await wrapper.find("[data-testid='help-context-button']").trigger("click");
		await flushPromises();
		const link = wrapper
			.findAllComponents({ name: "VBtn" })
			.find((b) => b.attributes("data-testid") === "help-context-open-article");
		expect(link?.props("to")).toBe("/help/articles/raeume/raum-anlegen#raum-erstellen");
		wrapper.unmount();
	});

	it("should render nothing for unknown references", async () => {
		const wrapper = await setup("unknown.key");
		expect(wrapper.find("[data-testid='help-context-button']").exists()).toBe(false);
		wrapper.unmount();
	});
});
