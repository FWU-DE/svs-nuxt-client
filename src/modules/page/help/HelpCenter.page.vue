<template>
	<DefaultWireframe max-width="full" data-testid="help-center-page">
		<template #header>
			<div class="help-page-width">
				<h1 data-testid="help-center-title">{{ t("pages.help.title") }}</h1>
				<p class="text-body-1 mb-4">{{ t("pages.help.subtitle") }}</p>
				<div role="search" :aria-label="t('pages.help.search.label')">
					<VTextField
						v-model="query"
						:label="t('pages.help.search.label')"
						:placeholder="t('pages.help.search.placeholder')"
						persistent-placeholder
						:prepend-inner-icon="mdiMagnify"
						type="search"
						variant="outlined"
						clearable
						:autofocus="canAutofocus"
						hide-details
						data-testid="help-search-input"
						@focus="store.ensureSearch()"
						@click:clear="query = ''"
					/>
					<div class="d-flex flex-wrap align-center ga-2 mt-3">
						<VChipGroup
							v-model="category"
							column
							selected-class="text-primary"
							:aria-label="t('pages.help.filter.category')"
							data-testid="help-category-filter"
						>
							<VChip
								v-for="c in store.categories"
								:key="c.id"
								:value="c.id"
								:lang="c.fallbackLocale"
								filter
								variant="outlined"
								size="small"
							>
								{{ c.title }}
							</VChip>
						</VChipGroup>
						<VSpacer />
						<VSwitch
							v-if="isLoggedIn"
							v-model="onlyRelevant"
							:label="t('pages.help.filter.onlyRelevant')"
							color="primary"
							density="compact"
							hide-details
							data-testid="help-relevant-switch"
						/>
					</div>
				</div>
			</div>
		</template>

		<div class="help-page-width">
			<VAlert v-if="store.error" type="error" variant="tonal" class="mb-4" data-testid="help-load-error">
				{{ t("error.load") }}
			</VAlert>
			<SvsLoading :loading-state="store.content || store.error ? 'loaded' : 'loading'">
				<!-- search results -->
				<VProgressLinear
					v-if="trimmedQuery && !store.isSearchReady && !store.error"
					indeterminate
					color="primary"
					data-testid="help-search-loading"
				/>
				<section v-else-if="trimmedQuery" data-testid="help-search-results">
					<!-- only the count is announced, not the whole list on every keystroke -->
					<p class="text-body-2 text-medium-emphasis mb-4" role="status">
						{{ t("pages.help.search.resultCount", { count: hits.length, query: trimmedQuery }, hits.length) }}
					</p>
					<VList v-if="hits.length" lines="three" class="pa-0">
						<VListItem
							v-for="hit in hits"
							:key="hit.article.id"
							:to="articleLink(hit.article.id, hit.section.id)"
							class="px-0 mb-2"
							:lang="hit.article.fallbackLocale"
							data-testid="help-search-hit"
						>
							<VListItemTitle class="text-wrap font-weight-bold">
								<HighlightedText :text="hit.article.title" :terms="hit.terms" />
								<span v-if="hit.section.title" class="font-weight-regular text-medium-emphasis">
									› <HighlightedText :text="hit.section.title" :terms="hit.terms" />
								</span>
							</VListItemTitle>
							<VListItemSubtitle class="text-wrap">
								<HighlightedText :text="hit.excerpt" :terms="hit.terms" />
							</VListItemSubtitle>
							<div class="text-caption text-medium-emphasis mt-1">
								{{ store.getCategory(hit.article.category)?.title }}
							</div>
						</VListItem>
					</VList>
					<EmptyState v-else :title="t('pages.help.search.noResults')" data-testid="help-search-empty">
						<template #media>
							<VIcon :icon="mdiMagnify" size="64" color="grey" />
						</template>
						<template #text>
							<p>{{ t("pages.help.search.noResultsHint") }}</p>
							<VBtn variant="outlined" class="mt-3" data-testid="help-search-show-all" @click="showAll">
								{{ t("pages.help.search.showAll") }}
							</VBtn>
						</template>
					</EmptyState>
					<div v-if="suggestions.length" class="d-flex justify-center align-center flex-wrap ga-2 mt-4">
						<span class="text-body-2">{{ t("pages.help.search.didYouMean") }}</span>
						<VBtn
							v-for="s in suggestions"
							:key="s"
							size="small"
							variant="tonal"
							rounded="pill"
							data-testid="help-search-suggestion"
							@click="query = s"
						>
							{{ s }}
						</VBtn>
					</div>
				</section>

				<!-- category overview -->
				<section v-else data-testid="help-category-overview" class="help-overview">
					<template v-for="c in visibleCategories" :key="c.id">
						<!-- a category whose articles all have a picture (e.g. "Erste Schritte" per role) is shown as tiles -->
						<section v-if="hasTiles(c.id)" class="help-tiles" :data-testid="`help-category-${c.id}`">
							<h2 class="help-section-title mb-1" :lang="c.fallbackLocale">{{ c.title }}</h2>
							<p v-if="c.description" class="text-body-2 text-medium-emphasis mb-3" :lang="c.fallbackLocale">
								{{ c.description }}
							</p>
							<ul class="help-tiles__list">
								<li v-for="a in articlesOf(c.id)" :key="a.id">
									<VCard
										variant="outlined"
										class="help-tile h-100"
										:to="articleLink(a.id)"
										:lang="a.fallbackLocale"
										:data-testid="`help-article-link-${a.id}`"
									>
										<img :src="a.image" alt="" class="help-tile__image" width="96" height="96" />
										<span class="help-tile__title">{{ a.title }}</span>
									</VCard>
								</li>
							</ul>
						</section>
						<VCard v-else variant="outlined" class="help-category-card" :data-testid="`help-category-${c.id}`">
							<VCardItem>
								<template #prepend>
									<VIcon :icon="getCategoryIcon(c.icon)" color="primary" size="28" />
								</template>
								<VCardTitle as="h2" class="help-section-title" :lang="c.fallbackLocale">{{ c.title }}</VCardTitle>
								<VCardSubtitle class="text-wrap" :lang="c.fallbackLocale">{{ c.description }}</VCardSubtitle>
							</VCardItem>
							<VList density="compact" class="pt-0">
								<VListItem
									v-for="a in articlesOf(c.id)"
									:key="a.id"
									:to="articleLink(a.id)"
									:title="a.title"
									:append-icon="mdiChevronRight"
									:lang="a.fallbackLocale"
									:data-testid="`help-article-link-${a.id}`"
								/>
							</VList>
						</VCard>
					</template>
				</section>
			</SvsLoading>
		</div>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { getCategoryIcon } from "./help-icons";
import HighlightedText from "./HighlightedText.vue";
import { buildPageTitle } from "@/utils/pageTitle";
import { useAppStore } from "@data-app";
import { useHelpCenterStore } from "@data-help";
import { mdiChevronRight, mdiMagnify } from "@icons/material";
import { SvsLoading } from "@ui-containers";
import { EmptyState } from "@ui-empty-state";
import { DefaultWireframe } from "@ui-layout";
import { refDebounced, useTitle } from "@vueuse/core";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const store = useHelpCenterStore();
const isLoggedIn = computed(() => useAppStore().isLoggedIn);

const query = ref(typeof route.query.q === "string" ? route.query.q : "");
const category = ref<string | undefined>(typeof route.query.category === "string" ? route.query.category : undefined);
const onlyRelevant = ref(route.query.all !== "1");

const debouncedQuery = refDebounced(query, 150);
const trimmedQuery = computed(() => (debouncedQuery.value ?? "").trim());

// keep the state in the URL, so searches can be shared and the back button works
watch([debouncedQuery, category, onlyRelevant], () => {
	router.replace({
		query: {
			...(trimmedQuery.value ? { q: trimmedQuery.value } : {}),
			...(category.value ? { category: category.value } : {}),
			...(onlyRelevant.value ? {} : { all: "1" }),
		},
	});
});

const hits = computed(() =>
	trimmedQuery.value
		? store.search(trimmedQuery.value, { onlyRelevant: onlyRelevant.value, category: category.value })
		: []
);
const suggestions = computed(() =>
	trimmedQuery.value && hits.value.length === 0 ? store.autoSuggest(trimmedQuery.value) : []
);

const articlesOf = (categoryId: string) => store.getArticlesByCategory(categoryId, onlyRelevant.value);
const visibleCategories = computed(() =>
	store.categories.filter((c) => (!category.value || c.id === category.value) && articlesOf(c.id).length > 0)
);

// on phones an autofocused field opens the keyboard and hides the page
const canAutofocus = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;

/** way out of an empty result: no query, no category, all roles */
const showAll = () => {
	query.value = "";
	category.value = undefined;
	onlyRelevant.value = false;
};

const hasTiles = (categoryId: string) => {
	const articles = articlesOf(categoryId);
	return articles.length > 0 && articles.every((a) => a.image);
};

const articleLink = (id: string, sectionId?: string) => `/help/articles/${id}${sectionId ? `#${sectionId}` : ""}`;

onMounted(() => store.ensureLoaded());
// the search texts are a separate chunk: load them with the first query (or when the field gets focus)
watch(
	trimmedQuery,
	(q) => {
		if (q) store.ensureSearch();
	},
	{ immediate: true }
);
useTitle(buildPageTitle(t("pages.help.title")));
</script>

<style lang="scss" scoped>
.help-page-width {
	max-width: 1200px;
}

// tiles span the row, the category cards flow in two columns without gaps under short cards
.help-overview {
	margin-top: 24px;
	columns: 2 400px;
	column-gap: 24px;
}

.help-tiles {
	column-span: all;
	margin-bottom: 24px;
}

.help-category-card {
	break-inside: avoid;
	margin-bottom: 24px;
}

.help-section-title {
	font-family: inherit;
	letter-spacing: normal;
	font-size: 1.25rem;
	font-weight: 600;
	line-height: 1.4;
}

.help-tiles__list {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(140px, 100%), 1fr));
	gap: 1rem;
	padding: 0;
	list-style: none;
}

.help-tile {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 0.75rem;
	padding: 1.25rem 1rem;
	text-align: center;
}

.help-tile__image {
	width: 96px;
	height: 96px;
	object-fit: contain;
}

.help-tile__title {
	font-weight: 600;
	line-height: 1.3;
}
</style>
