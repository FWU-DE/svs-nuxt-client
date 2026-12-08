export { useHelpCenterStore } from "./help-center.store";
export { createExcerpt, createHelpSearch, normalizeTerm } from "./help-search";
export { extractSectionHtml } from "./help-section";
export type { HelpTelemetryEvent, HelpTelemetryRecord } from "./help-telemetry";
export { resetHelpTelemetry, setHelpTelemetrySink, useHelpTelemetry } from "./help-telemetry";
export { filterTenantBlocks, isForTenant } from "./help-tenant";
export type {
	HelpArticle,
	HelpArticleType,
	HelpAudience,
	HelpCategory,
	HelpContentSource,
	HelpContextEntry,
	HelpGuide,
	HelpGuideOption,
	HelpLink,
	HelpSearchHit,
	HelpSearchTexts,
	HelpSection,
	HelpStart,
} from "./types";
export { HELP_ARTICLE_TYPES, HELP_AUDIENCES } from "./types";
