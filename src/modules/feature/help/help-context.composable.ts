import { type HelpContextEntry, useHelpCenterStore } from "@data-help";
import { computed, type MaybeRefOrGetter, onMounted, toValue } from "vue";

/**
 * Resolves a help reference for contextual help.
 *
 * @param helpRef context key from an article's frontmatter (e.g. "room.members")
 *                or article id with optional anchor (e.g. "raeume/mitglieder-verwalten#rollen-im-raum")
 */
export const useHelpContext = (helpRef: MaybeRefOrGetter<string>) => {
	const store = useHelpCenterStore();

	onMounted(() => store.ensureLoaded());

	const entry = computed<HelpContextEntry | undefined>(() =>
		store.content ? store.resolve(toValue(helpRef)) : undefined
	);

	const title = computed(() => entry.value?.section?.title || entry.value?.article.title || "");

	const html = computed(() => {
		if (!entry.value) return "";
		return entry.value.section ? entry.value.section.html : entry.value.article.html;
	});

	const articleLink = computed(() => {
		if (!entry.value) return undefined;
		const hash = entry.value.section ? `#${entry.value.section.id}` : "";
		return `/help/articles/${entry.value.article.id}${hash}`;
	});

	return { entry, title, html, articleLink, isLoading: computed(() => store.isLoading) };
};
