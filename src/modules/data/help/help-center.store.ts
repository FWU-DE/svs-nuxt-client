import { loadHelpContentModule } from "./help-content.loader";
import { createHelpSearch, type HelpSearch } from "./help-search";
import { extractSectionHtml } from "./help-section";
import { useHelpTelemetry } from "./help-telemetry";
import { filterTenantBlocks, isForTenant } from "./help-tenant";
import type {
	HelpArticle,
	HelpAudience,
	HelpCategory,
	HelpContentSource,
	HelpContextEntry,
	HelpGuide,
	HelpLink,
	HelpSearchHit,
} from "./types";
import { useAppStore } from "@data-app";
import { useEnvStore } from "@data-env";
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
			.loadSearchTexts(tenant.value)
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
						// blocks for other instances ("::: nur brb") never reach the page
						articleHtml[id] = filterTenantBlocks(html ?? "", tenant.value);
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

	/** instance of this deployment (brb, n21, thr, default); articles and blocks for other instances are hidden */
	const tenant = computed<string | undefined>(() => useEnvStore().env.SC_THEME?.toLowerCase() || undefined);

	const articles = computed<HelpArticle[]>(() =>
		(content.value?.articles ?? []).filter((a) => isForTenant(a.tenants, tenant.value))
	);
	const categories = computed<HelpCategory[]>(() => content.value?.categories ?? []);
	const isSearchReady = computed(() => searchEngine.value !== null);

	const userRoles = computed<string[]>(() => useAppStore().userRoles as string[]);

	/** audience preselected on the start page: the user's own role, otherwise everything */
	const defaultAudience = computed<HelpAudience>(() => {
		const roles = userRoles.value;
		if (roles.includes("administrator")) return "administrator";
		if (roles.includes("teacher")) return "teacher";
		if (roles.includes("student")) return "student";
		return "all";
	});

	/** articles without roles are for everybody; "all" shows everything */
	const isForAudience = (article: Pick<HelpArticle, "roles">, audience: HelpAudience): boolean =>
		audience === "all" || article.roles.length === 0 || article.roles.includes(audience);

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

	/** explicit `related` first, then articles sharing tags (same category counts a little) */
	const relatedArticles = (article: HelpArticle, limit = 4): HelpArticle[] => {
		const explicit = (article.related ?? [])
			.map((id) => getArticle(id))
			.filter((a): a is HelpArticle => !!a && a.id !== article.id);
		const tags = new Set(article.tags);
		const byTags = articles.value
			.filter((a) => a.id !== article.id && !explicit.includes(a))
			.map((a) => ({
				a,
				score: a.tags.filter((t) => tags.has(t)).length + (a.category === article.category ? 0.5 : 0),
			}))
			.filter(({ score }) => score > 0)
			.sort((x, y) => y.score - x.score)
			.map(({ a }) => a);
		return [...explicit, ...byTags].slice(0, limit);
	};

	const groups = computed(() => content.value?.start?.groups ?? []);
	const guides = computed<HelpGuide[]>(() => content.value?.guides ?? []);
	const getGuide = (id: string): HelpGuide | undefined => guides.value.find((g) => g.id === id);

	/** "Häufig gesucht" for an audience; links to articles hidden on this instance are left out */
	const popularLinks = (audience: HelpAudience): HelpLink[] => {
		const popular = content.value?.start?.popular ?? {};
		return (popular[audience] ?? popular.all ?? []).filter((link) => !!resolve(link.ref));
	};

	/** link to an article or one of its sections */
	const linkTo = (ref: string): string => {
		const [id, anchor] = ref.split("#");
		return `/help/articles/${id}${anchor ? `#${anchor}` : ""}`;
	};

	/**
	 * Articles that belong to the same page as a context key, for "Passend zu dieser Seite" in the help panel:
	 * every article with a context key of the same area (first part, "rooms" and "room" count as one).
	 */
	const entriesForPage = (helpRef: string): HelpContextEntry[] => {
		const area = (key: string) => key.split(".")[0].replace(/s$/, "");
		const target = area(helpRef);
		const seen = new Set<string>();
		const entries: HelpContextEntry[] = [];
		for (const article of articles.value) {
			for (const key of Object.keys(article.context)) {
				if (key === helpRef || area(key) !== target || seen.has(key)) continue;
				seen.add(key);
				const entry = resolve(key);
				if (entry) entries.push(entry);
			}
		}
		return entries;
	};

	const telemetry = useHelpTelemetry(() => ({ tenant: tenant.value }));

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
		tenant,
		defaultAudience,
		isForAudience,
		groups,
		guides,
		getGuide,
		popularLinks,
		linkTo,
		entriesForPage,
		track: telemetry.track,
		events: telemetry.events,
	};
});
