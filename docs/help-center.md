# Hilfebereich ohne Confluence – Architektur (Prototyp)

## Ziel

Die bisher per iframe eingebundene Confluence-Hilfe wird durch einen eigenen Hilfebereich im Frontend ersetzt: modular gepflegt, durchsuchbar, als Kontexthilfe wiederverwendbar und als Grundlage für KI nutzbar.

## Entscheidung: Markdown als Zwischenschicht

```
Confluence-Export (HTML) ──help:import──▶ content/help/de/**/*.md ──Vite-Plugin──▶ virtual:help-content ──▶ /help, Kontexthilfe
                                                    │
                                                    ├──help:validate──▶ CI (Links, Anker, Kontext-Schlüssel)
                                                    └──help:export-ai──▶ help-chunks.jsonl / llms.txt (RAG, Chatbot, MCP)
```

Warum Markdown + Frontmatter statt Inhalte direkt in Vue-Komponenten oder i18n-Dateien:

- **Pflegbar ohne Frontend-Kenntnisse**, Review per Pull Request, Historie in Git, Vorschau auf GitHub.
- **Eine Quelle, mehrere Ausgaben**: Hilfeseiten, Kontexthilfe, Suchindex und KI-Export entstehen aus denselben Dateien.
- **Modular**: Abschnitte (Überschriften mit Ankern) sind die kleinste wiederverwendbare Einheit; Bausteine (`_snippets`) vermeiden Dopplungen.
- **Entkopplung über Kontext-Schlüssel**: Code referenziert `room.members.roles`, die Redaktion entscheidet, welcher Abschnitt dazu gehört.
- **Portabel**: Der Ordner `content/help` kann später unverändert in ein eigenes Repository, ein Headless-CMS oder eine Docs-Site wandern; das Frontend braucht nur das generierte JSON.

## Bausteine im Code

| Ort | Zweck |
| --- | --- |
| `content/help/` | Inhalte + Autorenleitfaden (`README.md`) |
| `config/help-content/help-content.mjs` | Parser: Frontmatter, Abschnitte, Hinweisboxen, Bausteine, Links/Bilder, Validierung |
| `config/vite/help-content-plugin.ts` | stellt `virtual:help-content` bereit (eigener Lazy-Chunk), bündelt Bilder, Live-Reload |
| `config/help-content/confluence-import.mjs` | Confluence-HTML-Export → Markdown inkl. Anhänge, Makros, Links, Import-Bericht |
| `config/help-content/export-ai.mjs` | JSONL-Chunks, `llms.txt`, `llms-full.txt` |
| `src/modules/data/help` | Store: Laden, Rollenfilter, Kontext-Auflösung, Volltextsuche (MiniSearch, clientseitig) |
| `src/modules/feature/help` | `HelpContextButton`, `HelpSnippet`, `HelpArticleContent`, `useHelpContext` |
| `src/modules/page/help` | Seiten `/help` (Übersicht + Suche) und `/help/articles/:id` |

Beispielhaft angebunden: Kontexthilfe auf der Räume-Übersicht und der Mitgliederseite eines Raums, der Hilfelink im Räume-Willkommenshinweis zeigt auf den neuen Artikel, der Sidebar-Eintrag „Hilfeartikel“ öffnet die neue Seite. `/help/contact` bleibt vorerst im Legacy-Client.

## Suche

Clientseitig mit MiniSearch über alle Abschnitte: Präfix- und Tippfehlertoleranz, Umlaut-Normalisierung („Raume“ findet „Räume“), Gewichtung Titel > Abschnittstitel > Tags > Text, Treffer verlinken direkt auf den passenden Abschnitt. Bei einigen hundert Artikeln unkritisch (Inhalte werden erst beim Öffnen der Hilfe geladen). Bei deutlich größerem Umfang: Index zur Build-Zeit vorberechnen (`MiniSearch.toJSON`) oder serverseitige Suche.

## Offene Punkte / nächste Schritte

1. **Echten Confluence-Export importieren**, Import-Bericht abarbeiten, Kategorien/Rollen/Tags/Kontext-Schlüssel redaktionell ergänzen.
2. **Theme-/Instanz-Varianten** (dBildungscloud, BRB, THR, NBC): gemeinsame Basis + Overrides je Theme, z. B. `content/help/de/_themes/brb/…`, oder Bedingungen im Frontmatter.
3. **Mehrsprachigkeit**: weitere Ordner `en/`, `uk/`; Plugin lädt passend zur Nutzersprache mit Fallback `de`.
4. **Bilder**: große Screenshots → WebP, ggf. Auslagerung in einen Static-Bucket.
5. **Verweise ersetzen**: restliche Links auf `docs.dbildungscloud.de` (Admin-Tabellenlegende, Schuljahreswechsel, Migration-iframe …) auf Kontext-Schlüssel umstellen.
6. **KI**: `help-chunks.jsonl` in einen Vektorindex laden; Chatbot/Assistent antwortet mit Quellenlinks auf `/help/articles/…`. Optional MCP-Server, der die Chunks bereitstellt.
7. **Feedback** („War dieser Artikel hilfreich?“) und Suchbegriffe ohne Treffer auswerten, um Lücken zu finden.
8. **Redaktions-Workflow**: CODEOWNERS für `content/help`, ggf. Decap CMS/GitHub-Web-Editor für Nicht-Entwickler.
