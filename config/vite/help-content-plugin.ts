import {
	DEFAULT_CONTENT_DIR,
	findLocales,
	loadHelpContent,
	validateHelpContent,
} from "../help-content/help-content.mjs";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const PREFIX = "virtual:help-content";
const RESOLVED_PREFIX = `\0${PREFIX}`;

type ParsedArticle = {
	id: string;
	file: string;
	html: string;
	assets: string[];
	sections: { id: string; title: string; level: number; text: string }[];
	[key: string]: unknown;
};
type ParsedContent = { categories: unknown[]; articles: ParsedArticle[] };

export { findLocales };

const toPosix = (path: string) => path.split("\\").join("/");

/**
 * Generates the code of the virtual modules. Exported for tests.
 *
 *   virtual:help-content                      languages, each as lazy import of its index
 *   virtual:help-content/<locale>             index: categories, article metadata, sections, context keys
 *   virtual:help-content/<locale>/search      plain texts for the search
 *   virtual:help-content/<locale>/article/<id> HTML of one article plus imports of its images
 *
 * Each of them ends up in its own chunk, so the browser only loads the language of the user, the search
 * texts once somebody searches, and an article (with its images) once it is shown.
 */
export const createHelpContentModules = (contentDir: string, defaultLocale = "de") => {
	const cache = new Map<string, ParsedContent>();
	const get = (locale: string): ParsedContent => {
		if (!cache.has(locale)) cache.set(locale, loadHelpContent({ contentDir, locale }) as ParsedContent);
		return cache.get(locale) as ParsedContent;
	};

	const root = () => {
		const locales = findLocales(contentDir);
		const entries = locales.map((l) => `${JSON.stringify(l)}: () => import(${JSON.stringify(`${PREFIX}/${l}`)})`);
		return [
			`export const defaultLocale = ${JSON.stringify(locales.includes(defaultLocale) ? defaultLocale : locales[0])};`,
			`export const locales = {${entries.join(",")}};`,
		].join("\n");
	};

	const index = (locale: string) => {
		const content = get(locale);
		const articles = content.articles.map((a) => ({
			// only what the browser needs (no file paths, no build diagnostics, no text)
			id: a.id,
			title: a.title,
			description: a.description,
			category: a.category,
			roles: a.roles,
			tags: a.tags,
			context: a.context,
			order: a.order,
			updated: a.updated,
			status: a.status,
			source: a.source,
			sections: a.sections.map(({ id, title, level }) => ({ id, title, level })),
		}));
		const loaders = content.articles.map(
			(a) => `${JSON.stringify(a.id)}: () => import(${JSON.stringify(`${PREFIX}/${locale}/article/${a.id}`)})`
		);
		return [
			`const articleLoaders = {${loaders.join(",")}};`,
			`export default {`,
			`  locale: ${JSON.stringify(locale)},`,
			`  categories: ${JSON.stringify(content.categories)},`,
			`  articles: ${JSON.stringify(articles)},`,
			`  loadSearchTexts: () => import(${JSON.stringify(`${PREFIX}/${locale}/search`)}).then((m) => m.default),`,
			`  loadArticleHtml: (id) => articleLoaders[id]?.().then((m) => m.default),`,
			`};`,
		].join("\n");
	};

	const search = (locale: string) => {
		const texts = Object.fromEntries(
			get(locale).articles.map((a) => [a.id, Object.fromEntries(a.sections.map((s) => [s.id, s.text]))])
		);
		return `export default ${JSON.stringify(texts)};`;
	};

	const article = (locale: string, id: string) => {
		const a = get(locale).articles.find((x) => x.id === id);
		if (!a) return `export default undefined;`;
		const localeDir = join(contentDir, locale);
		const imports = a.assets.map((file, i) => `import asset${i} from ${JSON.stringify(`${file}?url`)};`);
		const assetMap = a.assets.map(
			(file, i) => `${JSON.stringify(toPosix(file.slice(localeDir.length + 1)))}: asset${i}`
		);
		return [
			...imports,
			`const assets = {${assetMap.join(",")}};`,
			`export default ${JSON.stringify(a.html)}.replace(/@help-asset:([^"\\s]+)/g, (m, p) => assets[p] ?? m);`,
		].join("\n");
	};

	/** returns the module code for a resolved id, or undefined if it is not ours */
	const load = (resolvedId: string): string | undefined => {
		if (!resolvedId.startsWith(RESOLVED_PREFIX)) return undefined;
		const path = resolvedId.slice(RESOLVED_PREFIX.length);
		if (path === "") return root();
		const [, locale, kind, ...rest] = path.split("/");
		if (!kind) return index(locale);
		if (kind === "search") return search(locale);
		if (kind === "article") return article(locale, rest.join("/"));
		return undefined;
	};

	return { load, get, clear: () => cache.clear() };
};

/**
 * Turns the Markdown help content (content/help/<locale>/**) into lazily loaded virtual modules
 * (see createHelpContentModules).
 *
 * - images referenced from Markdown are imported, so Vite bundles them with hashed names
 * - in dev mode, changes to the content trigger a reload and validation problems are logged
 */
export const HelpContent = (options: { contentDir?: string; defaultLocale?: string } = {}): Plugin => {
	const contentDir: string = options.contentDir ?? DEFAULT_CONTENT_DIR;
	const modules = createHelpContentModules(contentDir, options.defaultLocale);
	let isServe = false;

	return {
		name: "help-content",
		configResolved(config) {
			isServe = config.command === "serve";
		},
		resolveId(id) {
			return id === PREFIX || id.startsWith(`${PREFIX}/`) ? `\0${id}` : undefined;
		},
		load(id) {
			const code = modules.load(id);
			// rebuild when content changes in `vite build --watch` (the dev server uses the watcher below)
			if (code !== undefined && !isServe) {
				for (const locale of findLocales(contentDir)) {
					for (const file of readdirSync(join(contentDir, locale), { recursive: true, encoding: "utf8" })) {
						if (/\.(md|ya?ml|svg)$/.test(file)) this.addWatchFile(join(contentDir, locale, file));
					}
				}
			}
			return code;
		},
		configureServer(server) {
			const report = () => {
				for (const locale of findLocales(contentDir)) {
					const { errors, warnings } = validateHelpContent(modules.get(locale));
					[...errors, ...warnings].forEach((msg: string) =>
						server.config.logger.warn(`[help-content] ${locale}: ${msg}`)
					);
				}
			};
			report();
			server.watcher.add(contentDir);
			const onChange = (file: string) => {
				if (!file.startsWith(contentDir)) return;
				modules.clear();
				for (const mod of server.moduleGraph.idToModuleMap.values()) {
					if (mod.id?.startsWith(RESOLVED_PREFIX)) server.moduleGraph.invalidateModule(mod);
				}
				report();
				server.ws.send({ type: "full-reload" });
			};
			server.watcher.on("change", onChange);
			server.watcher.on("add", onChange);
			server.watcher.on("unlink", onChange);
		},
	};
};
