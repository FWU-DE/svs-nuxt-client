<template>
	<VBtn
		v-if="entry || isLoading"
		:icon="mdiHelpCircleOutline"
		variant="text"
		:size="size"
		:aria-label="t('feature.help.contextButton.ariaLabel', { title: title || t('global.sidebar.item.helpArea') })"
		:title="t('feature.help.contextButton.ariaLabel', { title: title || t('global.sidebar.item.helpArea') })"
		data-testid="help-context-button"
		@click="open"
	/>
	<VDialog v-model="isOpen" max-width="640" scrollable data-testid="help-context-dialog">
		<VCard>
			<VCardTitle class="d-flex align-center ga-2 pt-4 px-6">
				<VIcon :icon="mdiHelpCircleOutline" color="primary" />
				<span class="text-wrap" :lang="entry?.article.fallbackLocale">{{ title }}</span>
			</VCardTitle>
			<VCardSubtitle v-if="entry?.section" class="px-6" :lang="entry.article.fallbackLocale">{{
				entry.article.title
			}}</VCardSubtitle>
			<VCardText class="px-6" :lang="entry?.article.fallbackLocale">
				<p v-if="entry?.article.fallbackLocale" class="text-caption text-medium-emphasis mb-2" :lang="locale">
					{{ t("pages.help.article.fallback") }}
				</p>
				<p
					v-else-if="entry?.article.machineTranslated"
					class="text-caption text-medium-emphasis mb-2"
					data-testid="help-context-machine-translated"
				>
					{{ t("pages.help.article.machineTranslated") }}
				</p>
				<HelpArticleContent v-if="html !== undefined" :html="html" @navigate="isOpen = false" />
				<VProgressLinear v-else indeterminate color="primary" data-testid="help-context-loading" />
			</VCardText>
			<VCardActions class="px-6 pb-4">
				<VBtn
					v-if="articleLink"
					:to="articleLink"
					:append-icon="mdiArrowRight"
					variant="text"
					color="primary"
					data-testid="help-context-open-article"
					@click="isOpen = false"
				>
					{{ t("feature.help.contextButton.openArticle") }}
				</VBtn>
				<VSpacer />
				<VBtn variant="text" data-testid="help-context-close" @click="isOpen = false">
					{{ t("common.labels.close") }}
				</VBtn>
			</VCardActions>
		</VCard>
	</VDialog>
</template>

<script setup lang="ts">
import { useHelpContext } from "./help-context.composable";
import HelpArticleContent from "./HelpArticleContent.vue";
import { mdiArrowRight, mdiHelpCircleOutline } from "@icons/material";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
	defineProps<{
		/** context key (e.g. "room.members") or article id with optional #anchor */
		helpRef: string;
		size?: "x-small" | "small" | "default";
	}>(),
	{ size: "small" }
);

const { t, locale } = useI18n();
const isOpen = ref(false);
const { entry, title, html, articleLink, isLoading, load } = useHelpContext(() => props.helpRef);

const open = () => {
	isOpen.value = true;
	load();
};
</script>
