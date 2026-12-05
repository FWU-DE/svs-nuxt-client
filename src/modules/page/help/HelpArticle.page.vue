<template>
	<DefaultWireframe max-width="full" :breadcrumbs="breadcrumbs" data-testid="help-article-page">
		<template #header>
			<template v-if="article">
				<h1 :lang="article.fallbackLocale" data-testid="help-article-title">{{ article.title }}</h1>
				<p
					v-if="showDescription"
					:lang="article.fallbackLocale"
					class="text-body-1 text-medium-emphasis mb-2"
					data-testid="help-article-description"
				>
					{{ article.description }}
				</p>
				<div class="d-flex flex-wrap align-center ga-2 mb-2 text-caption text-medium-emphasis">
					<VChip v-for="role in article.roles" :key="role" size="x-small" variant="tonal">
						{{ t(`pages.help.roles.${role}`, role) }}
					</VChip>
					<VChip v-if="article.status" size="small" color="warning" variant="tonal" data-testid="help-article-status">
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
			<div v-if="article" ref="layout" class="help-article-layout" :class="{ wide }" :lang="article.fallbackLocale">
				<aside v-if="toc.length > 1" class="help-article-aside">
					<HelpArticleToc
						:items="toc"
						:active-id="activeId"
						:label="t('pages.help.article.toc')"
						:collapsible="!wide"
						@select="scrollTo"
					/>
				</aside>
				<article class="help-article-main">
					<HelpArticleContent v-if="html !== undefined" :html="html" />
					<VAlert
						v-else-if="store.hasArticleError(articleId)"
						type="error"
						variant="tonal"
						data-testid="help-article-load-error"
					>
						{{ t("error.load") }}
						<template #append>
							<VBtn variant="text" data-testid="help-article-retry" @click="store.loadArticle(articleId)">
								{{ t("pages.help.article.retry") }}
							</VBtn>
						</template>
					</VAlert>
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
import HelpArticleToc from "./HelpArticleToc.vue";
import { buildPageTitle } from "@/utils/pageTitle";
import { useHelpCenterStore } from "@data-help";
import { HelpArticleContent, scrollToHelpSection } from "@feature-help";
import { mdiFileQuestionOutline } from "@icons/material";
import { SvsLoading } from "@ui-containers";
import { EmptyState } from "@ui-empty-state";
import { type Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useElementSize, useEventListener, useTitle } from "@vueuse/core";
import dayjs from "dayjs";
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

const props = defineProps<{ articleId: string }>();

const { t } = useI18n();
const route = useRoute();
const store = useHelpCenterStore();

const article = computed(() => store.getArticle(props.articleId));
/** the text is a separate chunk per article; undefined while loading */
const html = computed(() => store.getArticleHtml(props.articleId));
/** imported articles often start with their description; then the header would repeat it */
const showDescription = computed(() => {
	const description = article.value?.description?.trim();
	if (!description) return false;
	if (html.value === undefined) return true;
	const intro = html.value
		.replace(/<\/?(p|h\d|li|ul|ol|div|br|blockquote)\b[^>]*>/g, " ")
		.replace(/<[^>]+>/g, "")
		.replace(/\s+/g, " ")
		.trim();
	return !intro.startsWith(description.replace(/\s+/g, " ").slice(0, 80));
});
const category = computed(() => (article.value ? store.getCategory(article.value.category) : undefined));
const toc = computed(() => article.value?.sections.filter((s) => s.id && s.level <= 3) ?? []);
const related = computed(() => (article.value ? store.relatedArticles(article.value) : []));
const formattedDate = computed(() => (article.value?.updated ? dayjs(article.value.updated).format("DD.MM.YYYY") : ""));

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: "/help" },
	...(category.value ? [{ title: category.value.title, to: `/help?category=${category.value.id}` }] : []),
	{ title: article.value?.title ?? "", disabled: true },
]);

// the table of contents moves next to the article when the article area (not the window) is wide enough,
// so it also works with the sidebar open
const layout = useTemplateRef<HTMLElement>("layout");
const { width: layoutWidth } = useElementSize(layout);
const wide = computed(() => layoutWidth.value >= 960);

/** heading the reader is at: the last one that has passed the top bar */
const activeId = ref<string>();
const SPY_OFFSET = 120;
let lockedUntil = 0;
const updateActive = () => {
	if (Date.now() < lockedUntil) return;
	let current: string | undefined;
	for (const item of toc.value) {
		const el = document.getElementById(item.id);
		if (!el) continue;
		if (el.getBoundingClientRect().top - SPY_OFFSET <= 0) current = item.id;
		else break;
	}
	activeId.value = current ?? toc.value[0]?.id;
};
let frame = 0;
// capture: the page may scroll in an inner container instead of the window
useEventListener(
	document,
	"scroll",
	() => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(updateActive);
	},
	{ capture: true, passive: true }
);

const scrollTo = (id: string) => {
	// moves the focus to the heading too, so keyboard and screen reader users continue there
	scrollToHelpSection(id);
	history.replaceState(history.state, "", `#${id}`);
	// keep the clicked entry highlighted while smooth scrolling passes other headings
	activeId.value = id;
	lockedUntil = Date.now() + 800;
};

// deep links (e.g. from search results or context help) point to a section
watch(
	[html, () => route.hash],
	async ([h, hash]) => {
		if (h === undefined) return;
		await nextTick();
		if (hash) scrollToHelpSection(decodeURIComponent(hash.slice(1)), document, { smooth: false });
		updateActive();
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
	// DefaultWireframe drops its top margin for max-width="full"
	margin-top: 24px;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 1.5rem;
	max-width: 1400px;

	&.wide {
		grid-template-columns: minmax(0, 1fr) 260px;
		gap: 3rem;

		.help-article-aside {
			order: 2;
			position: sticky;
			top: calc(var(--topbar-height) + 24px);
			align-self: start;
			max-height: calc(100vh - var(--topbar-height) - 48px);
			overflow-y: auto;
			padding-bottom: 24px;
			overscroll-behavior: contain;
		}
	}
}

.help-article-main {
	min-width: 0;
}
</style>
