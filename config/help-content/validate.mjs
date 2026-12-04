#!/usr/bin/env node
/* eslint-disable no-console -- CLI script */
// Checks the help content for broken links, missing sections, duplicate context keys, …
// Usage: npm run help:validate [-- --strict]   (--strict: warnings fail too)
import { findLocales, loadHelpContent, validateHelpContent } from "./help-content.mjs";

const strict = process.argv.includes("--strict");
let failed = false;
for (const locale of findLocales()) {
	const content = loadHelpContent({ locale });
	const { errors, warnings } = validateHelpContent(content);

	warnings.forEach((w) => console.warn(`⚠  ${locale}: ${w}`));
	errors.forEach((e) => console.error(`✖  ${locale}: ${e}`));
	console.log(
		`${locale}: ${content.articles.length} Artikel in ${content.categories.length} Kategorien geprüft: ${errors.length} Fehler, ${warnings.length} Warnungen`
	);
	failed ||= errors.length > 0 || (strict && warnings.length > 0);
}
process.exit(failed ? 1 : 0);
