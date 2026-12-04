#!/usr/bin/env node
/* eslint-disable no-console -- CLI script */
// Checks the help content for broken links, missing sections, duplicate context keys, …
// Usage: npm run help:validate [-- --strict]   (--strict: warnings fail too)
import { loadHelpContent, validateHelpContent } from "./help-content.mjs";

const strict = process.argv.includes("--strict");
const content = loadHelpContent();
const { errors, warnings } = validateHelpContent(content);

warnings.forEach((w) => console.warn(`⚠  ${w}`));
errors.forEach((e) => console.error(`✖  ${e}`));
console.log(
	`\n${content.articles.length} Artikel in ${content.categories.length} Kategorien geprüft: ${errors.length} Fehler, ${warnings.length} Warnungen`
);
process.exit(errors.length || (strict && warnings.length) ? 1 : 0);
