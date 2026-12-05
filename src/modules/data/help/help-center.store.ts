import { loadHelpContentModule } from "./help-content.loader";
import { createHelpSearch, type HelpSearch } from "./help-search";
import { extractSectionHtml } from "./help-section";
import type { HelpArticle, HelpCategory, HelpContentSource, HelpContextEntry, HelpSearchHit } from "./types";
import { useAppStore } from "@data-app";
import { defineStore } from "pinia";
import { computed, reactive, ref, shallowRef } from "vue";

export const useHelpCenterStore = defineStore("helpCenterStore", () => {
	/** index of the current language: categories, article metadata, sections, context keys */
	const content = shallowRef<HelpContentSource | null>(null);
	const isLoading = ref(false);
	const error = ref<unknown>(null);
	const searchEngine = shallowRef<HelpSearch | null>(null);
	/** article id -> HTML, filled on demand; no prototype, so ids like "constructor" are just unknown */
	const articleHtml = reactive<Record<string, string>>(Object.create(null));
	/** articles whose text could not be loaded */
	const articleErrors = reactive(new Set<string>());
	let pending: Promise<void> | null = null;
	let pendingSearch: Promise<void> | null = null;
	const pendingArticles = new Map<string, Promise<void>>();

	const userLocale = () => (useAppStore().userLocale as string | undefined) ?? "de";

	/** loads the index of the user's language (or the default language); cheap to call repeatedly */
	let loadedFor: string | null = null;
	let pendingFor: string | null = null;
	const ensureLoaded = async (): Promise<void> => {
		const locale = userLocale();
		if (content.value && loadedFor === locale) return;
		if (pending && pendingFor === locale) return pending;
		pendingFor = locale;
		pending = (async () => {
			isLoading.value = true;
			try {
				const source = await loadHelpContentModule(locale);
				if (pendingFor !== locale) return; // language changed meanwhile
				// a different language: drop what was loaded for the previous one
				searchEngine.value = null;
				pendingSearch = null;
				Object.keys(articleHtml).forEach((id) => delete articleHtml[id]);
				articleErrors.clear();
				content.value = source;
				loadedFor = locale;
				error.value = null;
			} catch (e) {
				error.value = e;
			} finally {
				if (pendingFor === locale) {
					isLoading.value = false;
					pending = null;
				}
			}
		})();
		return pending;
	};

	/** loads the search texts and builds the index – only once somebody searches */
	const ensureSearch = async (): Promise<void> => {
		await ensureLoaded();
		const source = content.value;
		if (!source || searchEngine.value) return;
		pendingSearch ??= source
			.loadSearchTexts()
			.then((texts) => {
				searchEngine.value = createHelpSearch(source.articles, texts, source.synonyms);
			})
			.catch((e) => {
				error.value = e;
				pendingSearch = null;
			});
		return pendingSearch;
	};

	/** loads the HTML (and thereby the images) of one article */
	const loadArticle = async (id: string): Promise<void> => {
		await ensureLoaded();
		const source = content.value;
		if (!source || id in articleHtml || !getArticle(id)) return;
		articleErrors.delete(id);
		if (!pendingArticles.has(id)) {
			pendingArticles.set(
				id,
				source
					.loadArticleHtml(id)
					.then((html) => {
						articleHtml[id] = html ?? "";
					})
					.catch(() => {
						// e.g. the chunk could not be loaded (offline, new deployment): the page offers a retry
						articleErrors.add(id);
					})
					.finally(() => pendingArticles.delete(id))
			);
		}
		return pendingArticles.get(id);
	};

	const articles = computed<HelpArticle[]>(() => content.value?.articles ?? []);
	const categories = computed<HelpCategory[]>(() => content.value?.categories ?? []);
	const isSearchReady = computed(() => searchEngine.value !== null);

	const userRoles = computed<string[]>(() => useAppStore().userRoles as string[]);

	/** articles without roles are for everybody; administrators see everything */
	const isRelevantForUser = (article: HelpArticle): boolean =>
		article.roles.length === 0 ||
		userRoles.value.length === 0 ||
		userRoles.value.includes("administrator") ||
		article.roles.some((role) => userRoles.value.includes(role));

	const getArticle = (id: string): HelpArticle | undefined => articles.value.find((a) => a.id === id);

	/** undefined until loadArticle(id) has finished */
	const getArticleHtml = (id: string): string | undefined => articleHtml[id];
	const hasArticleError = (id: string): boolean => articleErrors.has(id);

	/** whole article (no section) or one section; undefined until the article is loaded */
	const getEntryHtml = (entry: HelpContextEntry): string | undefined => {
		const html = articleHtml[entry.article.id];
		if (html === undefined) return undefined;
		return entry.section ? extractSectionHtml(html, entry.section.id) : html;
	};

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

	/** empty until ensureSearch() has finished */
	const search = (query: string, options: { onlyRelevant?: boolean; category?: string } = {}): HelpSearchHit[] =>
		searchEngine.value?.search(
			query,
			(a) => (!options.onlyRelevant || isRelevantForUser(a)) && (!options.category || a.category === options.category)
		) ?? [];

	const autoSuggest = (query: string): string[] => searchEngine.value?.autoSuggest(query) ?? [];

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
		isSearchReady,
		error,
		articles,
		categories,
		ensureLoaded,
		ensureSearch,
		hasArticleError,
		loadArticle,
		isRelevantForUser,
		getArticle,
		getArticleHtml,
		getEntryHtml,
		getCategory,
		getArticlesByCategory,
		resolve,
		search,
		autoSuggest,
		relatedArticles,
	};
});
