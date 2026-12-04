import { loadHelpContentModule } from "./help-content.loader";
import { createHelpSearch, type HelpSearch } from "./help-search";
import type { HelpArticle, HelpCategory, HelpContent, HelpContextEntry, HelpSearchHit } from "./types";
import { useAppStore } from "@data-app";
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";

export const useHelpCenterStore = defineStore("helpCenterStore", () => {
	const content = shallowRef<HelpContent | null>(null);
	const isLoading = ref(false);
	const error = ref<unknown>(null);
	let searchEngine: HelpSearch | null = null;
	let pending: Promise<void> | null = null;

	const ensureLoaded = async (): Promise<void> => {
		if (content.value) return;
		pending ??= (async () => {
			isLoading.value = true;
			try {
				content.value = await loadHelpContentModule();
				searchEngine = createHelpSearch(content.value.articles);
			} catch (e) {
				error.value = e;
				pending = null;
			} finally {
				isLoading.value = false;
			}
		})();
		return pending;
	};

	const articles = computed<HelpArticle[]>(() => content.value?.articles ?? []);
	const categories = computed<HelpCategory[]>(() => content.value?.categories ?? []);

	const userRoles = computed<string[]>(() => useAppStore().userRoles as string[]);

	/** articles without roles are for everybody; administrators see everything */
	const isRelevantForUser = (article: HelpArticle): boolean =>
		article.roles.length === 0 ||
		userRoles.value.length === 0 ||
		userRoles.value.includes("administrator") ||
		article.roles.some((role) => userRoles.value.includes(role));

	const getArticle = (id: string): HelpArticle | undefined => articles.value.find((a) => a.id === id);

	const getCategory = (id: string): HelpCategory | undefined => categories.value.find((c) => c.id === id);

	const getArticlesByCategory = (categoryId: string, onlyRelevant = false): HelpArticle[] =>
		articles.value.filter((a) => a.category === categoryId && (!onlyRelevant || isRelevantForUser(a)));

	/**
	 * Resolves a help reference for contextual help. Accepts
	 *   - a context key from an article's frontmatter, e.g. "room.members"
	 *   - an article id with optional anchor, e.g. "raeume/mitglieder-verwalten#rollen-im-raum"
	 */
	const resolve = (ref: string): HelpContextEntry | undefined => {
		for (const article of articles.value) {
			if (ref in article.context) {
				const anchor = article.context[ref];
				return { key: ref, article, section: anchor ? article.sections.find((s) => s.id === anchor) : undefined };
			}
		}
		const [id, anchor] = ref.split("#");
		const article = getArticle(id);
		if (!article) return undefined;
		return { key: ref, article, section: anchor ? article.sections.find((s) => s.id === anchor) : undefined };
	};

	const search = (query: string, options: { onlyRelevant?: boolean; category?: string } = {}): HelpSearchHit[] =>
		searchEngine?.search(
			query,
			(a) => (!options.onlyRelevant || isRelevantForUser(a)) && (!options.category || a.category === options.category)
		) ?? [];

	const autoSuggest = (query: string): string[] => searchEngine?.autoSuggest(query) ?? [];

	const relatedArticles = (article: HelpArticle, limit = 4): HelpArticle[] => {
		const tags = new Set(article.tags);
		return articles.value
			.filter((a) => a.id !== article.id)
			.map((a) => ({
				a,
				score: a.tags.filter((t) => tags.has(t)).length + (a.category === article.category ? 0.5 : 0),
			}))
			.filter(({ score }) => score > 0)
			.sort((x, y) => y.score - x.score)
			.slice(0, limit)
			.map(({ a }) => a);
	};

	return {
		content,
		isLoading,
		error,
		articles,
		categories,
		ensureLoaded,
		isRelevantForUser,
		getArticle,
		getCategory,
		getArticlesByCategory,
		resolve,
		search,
		autoSuggest,
		relatedArticles,
	};
});
