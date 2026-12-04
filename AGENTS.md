# AGENTS.md

Instructions for coding agents (Claude Code, Codex, Copilot, Cursor, …). General project conventions are in [.github/instructions/copilot-instructions.md](.github/instructions/copilot-instructions.md); this file adds what is not obvious from the code.

## Architecture decisions

- Decisions and their reasons are recorded in [docs/adr/](docs/adr/README.md). Read the relevant ADR before changing an area it covers.
- For a new architectural decision, add a new ADR (`NNNN-title.md`, next number) and list it in `docs/adr/README.md`. Do not rewrite an accepted ADR; supersede it with a new one.

## Help center (`/help`)

Background: [ADR 0001](docs/adr/0001-hilfebereich-markdown-statt-confluence.md), architecture: [docs/help-center.md](docs/help-center.md), author guide: [content/help/README.md](content/help/README.md).

The help content is Markdown with YAML frontmatter in `content/help/<locale>/`, turned into lazy chunks by the Vite plugin `config/vite/help-content-plugin.ts`. Confluence is no longer the source.

**Where things are**

| What | Where |
| --- | --- |
| Articles, categories, snippets, images | `content/help/<locale>/` (`_categories.yml`, `_snippets/`, `assets/`) |
| Parser, validator, image tools, Confluence import, AI export | `config/help-content/` |
| Store, search, loader | `src/modules/data/help/` |
| Context help (`HelpContextButton`, `HelpSnippet`, `useHelpContext`) | `src/modules/feature/help/` |
| Pages `/help`, `/help/articles/:id` | `src/modules/page/help/` |

**Rules**

- After changing content or the pipeline run `npm run help:validate` and `npx vitest run config src/modules/data/help src/modules/feature/help src/modules/page/help`. Broken links, anchors, images and context keys fail the tests.
- Contextual help: map a context key to a section anchor in the article's frontmatter (`context: { room.members: wie-fuege-ich-personen-einem-raum-hinzu }`) and use `<HelpContextButton help-ref="room.members" />`. Never reference headings or article paths from components directly. Keys used in code are checked in `config/help-content/help-content.unit.ts`; add new ones there.
- Load help content only through `src/modules/data/help/help-content.loader.ts` / the store. Never import `virtual:help-content*` elsewhere. Loading is incremental (index per language → search texts → one article); keep texts and images out of the index.
- Render help HTML only via `HelpArticleContent` (DOMPurify config `helpContent`). Extend that config instead of bypassing it.
- Images: alt text is required. Run `npm run help:optimize-images` after adding images. Screenshots of simple UI can be rebuilt as themeable `*.theme.svg` (colours only via the `help-svg-*` classes, no `style`, no scripts; see ADR 0001).
- Do not edit `content/help/import-report-*.md` or `.confluence-cache/` (generated, not committed).

**Translations**

- A language is a folder `content/help/<locale>/` with `_categories.yml`. Missing articles fall back to German automatically; do not copy German articles into other languages as placeholders.
- A translation uses the same file path, the same context keys and the same anchors as the German article. Give translated headings the German anchor explicitly: `## Create a room {#wie-erstelle-ich-einen-raum}`.
- **If you (an agent) translate an article, set `translation: machine` in its frontmatter** and `updated` to the date of the German version you translated. Users then see a "translated automatically" hint. Only a human reviewer sets `translation: human` or removes the field.
- When you change a German article, update its `updated` date; the validator then flags translations that are older.

**Confluence import** (only for migrating remaining pages): `npm run help:fetch` and `npm run help:import`, see `content/help/README.md`. Node's `fetch` needs `NODE_USE_ENV_PROXY=1` behind a proxy. Imported articles carry `status: importiert` until an editor has reviewed them.
