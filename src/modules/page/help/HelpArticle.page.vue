<template>
	<DefaultWireframe max-width="native" :breadcrumbs="breadcrumbs" data-testid="help-article-page">
		<template #header>
			<template v-if="article">
				<h1 :lang="article.fallbackLocale" data-testid="help-article-title">{{ article.title }}</h1>
				<p v-if="article.description" :lang="article.fallbackLocale" class="text-body-1 text-medium-emphasis mb-2">
					{{ article.description }}
				</p>
				<div class="d-flex flex-wrap align-center ga-2 mb-2 text-caption text-medium-emphasis">
					<VChip v-for="role in article.roles" :key="role" size="x-small" variant="tonal">
						{{ t(`pages.help.roles.${role}`, role) }}
					</VChip>
					<VChip v-if="article.status" size="x-small" color="warning" variant="tonal" data-testid="help-article-status">
						{{ t(`pages.help.status.${article.status}`, article.status) }}
					</VChip>
					<span v-if="article.updated">{{ t("pages.help.article.updated", { date: formattedDate }) }}</span>
				</div>
			</template>
		</template>

		<VAlert v-if="store.error" type="error" variant="tonal" class="mb-4" data-testid="help-load-error">
			{{ t("error.load") }}
		</VAlert>
		<SvsLoading :loading-state="store.content || store.error ? 'loaded' : 'loading'">
			<VAlert
				v-if="article?.fallbackLocale"
				type="info"
				variant="tonal"
				density="compact"
				class="mb-4"
				data-testid="help-article-fallback"
			>
				{{ t("pages.help.article.fallback") }}
			</VAlert>
			<VAlert
				v-if="article?.machineTranslated"
				type="info"
				variant="tonal"
				density="compact"
				class="mb-4"
				data-testid="help-article-machine-translated"
			>
				{{ t("pages.help.article.machineTranslated") }}
			</VAlert>
			<div v-if="article" class="help-article-layout" :lang="article.fallbackLocale">
				<nav
					v-if="toc.length > 1"
					class="help-toc"
					:aria-label="t('pages.help.article.toc')"
					data-testid="help-article-toc"
				>
					<p class="text-overline">{{ t("pages.help.article.toc") }}</p>
					<ul>
						<li v-for="s in toc" :key="s.id" :class="`level-${s.level}`">
							<a :href="`#${s.id}`" @click.prevent="scrollTo(s.id)">{{ s.title }}</a>
						</li>
					</ul>
				</nav>
				<article class="help-article-main">
					<HelpArticleContent v-if="html !== undefined" :html="html" />
					<VProgressLinear v-else indeterminate color="primary" data-testid="help-article-loading" />

					<VDivider class="my-8" />
					<section v-if="related.length" data-testid="help-article-related">
						<h2 class="text-h6 mb-2">{{ t("pages.help.article.related") }}</h2>
						<VList density="compact" class="pa-0">
							<VListItem
								v-for="r in related"
								:key="r.id"
								:to="`/help/articles/${r.id}`"
								:title="r.title"
								:subtitle="r.description"
								class="px-0"
							/>
						</VList>
					</section>
					<p class="text-body-2 mt-6">
						{{ t("pages.help.article.notHelpful") }}
						<a href="/help/contact">{{ t("global.sidebar.item.contactSupport") }}</a>
					</p>
				</article>
			</div>
			<EmptyState
				v-else-if="store.content"
				:title="t('pages.help.article.notFound')"
				data-testid="help-article-not-found"
			>
				<template #media>
					<VIcon :icon="mdiFileQuestionOutline" size="64" color="grey" />
				</template>
				<template #text>
					<RouterLink to="/help">{{ t("pages.help.article.backToOverview") }}</RouterLink>
				</template>
			</EmptyState>
		</SvsLoading>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { buildPageTitle } from "@/utils/pageTitle";
import { useHelpCenterStore } from "@data-help";
import { HelpArticleContent } from "@feature-help";
import { mdiFileQuestionOutline } from "@icons/material";
import { SvsLoading } from "@ui-containers";
import { EmptyState } from "@ui-empty-state";
import { type Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import dayjs from "dayjs";
import { computed, nextTick, onMounted, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

const props = defineProps<{ articleId: string }>();

const { t } = useI18n();
const route = useRoute();
const store = useHelpCenterStore();

const article = computed(() => store.getArticle(props.articleId));
/** the text is a separate chunk per article; undefined while loading */
const html = computed(() => store.getArticleHtml(props.articleId));
const category = computed(() => (article.value ? store.getCategory(article.value.category) : undefined));
const toc = computed(() => article.value?.sections.filter((s) => s.id && s.level <= 3) ?? []);
const related = computed(() => (article.value ? store.relatedArticles(article.value) : []));
const formattedDate = computed(() => (article.value?.updated ? dayjs(article.value.updated).format("DD.MM.YYYY") : ""));

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: "/help" },
	...(category.value ? [{ title: category.value.title, to: `/help?category=${category.value.id}` }] : []),
	{ title: article.value?.title ?? "", disabled: true },
]);

const scrollTo = (id: string) => {
	document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
	history.replaceState(history.state, "", `#${id}`);
};

// deep links (e.g. from search results or context help) point to a section
watch(
	[html, () => route.hash],
	async ([h, hash]) => {
		if (h === undefined || !hash) return;
		await nextTick();
		document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
	},
	{ immediate: true }
);

watch(article, (a) => useTitle(buildPageTitle(a?.title ?? t("pages.help.title"))), { immediate: true });

onMounted(() => store.ensureLoaded());
watch(
	() => [props.articleId, store.content] as const,
	([id, content]) => {
		if (content) store.loadArticle(id);
	},
	{ immediate: true }
);
</script>

<style lang="scss" scoped>
.help-article-layout {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 2rem;

	@media (min-width: 1280px) {
		grid-template-columns: minmax(0, 1fr) 240px;

		.help-toc {
			order: 2;
			position: sticky;
			top: 80px;
			align-self: start;
		}
	}
}

.help-toc ul {
	list-style: none;
	padding: 0;
	border-left: 2px solid rgba(var(--v-theme-on-surface), 0.12);

	li {
		padding: 0.2rem 0 0.2rem 0.75rem;
		font-size: 0.875rem;

		&.level-3 {
			padding-left: 1.5rem;
		}
	}

	a {
		color: inherit;
		text-decoration: none;

		&:hover {
			text-decoration: underline;
		}
	}
}
</style>
