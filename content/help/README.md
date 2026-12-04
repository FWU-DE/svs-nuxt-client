# Hilfebereich – Inhalte pflegen

Alle Hilfeartikel liegen als Markdown-Dateien in diesem Ordner. Sie werden beim Build in das Frontend übernommen (Seite `/help`), sind durchsuchbar, können als Kontexthilfe in der Oberfläche eingeblendet werden und lassen sich für KI-Anwendungen exportieren.

> Die Artikel mit `status: beispiel` sind Platzhalter für den Prototyp. Sie werden durch die aus Confluence importierten Inhalte ersetzt.

## Aufbau

```
content/help/
  de/                          Sprache (weitere Sprachen später als en/, uk/, …)
    _categories.yml            Kategorien: Titel, Beschreibung, Icon, Reihenfolge
    _snippets/                 wiederverwendbare Bausteine (werden in Artikel eingebunden)
    assets/                    Bilder und Dateien
    raeume/                    eine Kategorie = ein Ordner
      raum-anlegen.md          ein Artikel; Dateipfad = Artikel-ID = URL (/help/articles/raeume/raum-anlegen)
```

## Ein Artikel

```markdown
---
title: Einen Raum anlegen
description: Ein Satz, der in Suche und Übersicht angezeigt wird.
roles: [teacher, administrator] # leer = für alle; Werte: teacher, student, administrator
tags: [raum, anlegen] # Synonyme/Suchbegriffe, die im Text nicht vorkommen
context: # Kontexthilfe: Schlüssel -> Abschnitt (~ = ganzer Artikel)
  rooms.overview: ~
  rooms.create: raum-erstellen
order: 1 # Reihenfolge innerhalb der Kategorie
updated: 2026-12-01
---

Einleitung …

## Raum erstellen

1. Schritt eins
2. Schritt zwei
```

- **Überschriften** `##`/`###` gliedern den Artikel. Jede Überschrift wird zu einem Abschnitt mit eigenem Anker (`#raum-erstellen`), der verlinkt, gesucht und als Kontexthilfe eingeblendet werden kann.
- Soll ein Anker stabil bleiben, auch wenn sich die Überschrift ändert: `## Rollen im Raum {#rollen}`.
- **Links** auf andere Artikel relativ zur Datei: `[Mitglieder](mitglieder-verwalten.md#rollen-im-raum)`. So funktionieren sie auch in der GitHub-Vorschau und werden beim Build geprüft.
- **Bilder** relativ: `![Alternativtext ist Pflicht](../assets/raum-erstellen.svg)`.
- **Hinweisboxen**:
  ```markdown
  > [!NOTE] | [!TIP] | [!IMPORTANT] | [!WARNING] | [!CAUTION] Text der Box
  ```
- **Bausteine** aus `_snippets/` einbinden: `<!-- include: datenschutz-hinweis -->`. Ändert man den Baustein, ändert er sich in allen Artikeln.

## Kontexthilfe im Frontend

Entwicklerinnen und Entwickler verwenden nur den Schlüssel, nicht den Artikelpfad:

```vue
<HelpContextButton help-ref="room.members.roles" />
<!-- ?-Button, öffnet Dialog mit dem Abschnitt -->
<HelpSnippet help-ref="administration.legend" />
<!-- Abschnitt direkt eingebettet -->
```

Welcher Artikel/Abschnitt angezeigt wird, entscheidet die Redaktion über `context:` im Artikel – Inhalte können also umgezogen werden, ohne Code anzufassen.

## Prüfen

```bash
npm run help:validate        # kaputte Links/Anker, doppelte Kontext-Schlüssel, unbekannte Kategorien
```

Die Prüfung läuft auch in den Unit-Tests, ein kaputter Link lässt also die CI fehlschlagen. Im Dev-Server (`npm run serve`) werden Änderungen sofort angezeigt und Probleme im Terminal gemeldet.

## Confluence-Import

```bash
npm run help:import -- --export ./pfad/zum/confluence-html-export --out content/help/de --base-url https://docs.dbildungscloud.de
```

Erwartet wird ein HTML-Export eines Bereichs (Confluence: _Bereichswerkzeuge → Inhaltswerkzeuge → Exportieren → HTML_). Importierte Artikel bekommen `status: importiert` und werden mit einem Hinweis angezeigt, bis sie redaktionell geprüft sind (dann `status` entfernen, `roles`, `tags`, `context` ergänzen). Bestehende Dateien werden nur mit `--overwrite` überschrieben. Ein Bericht mit allen Stellen, die Nacharbeit brauchen (fehlende Bilder, nicht auflösbare Links, komplexe Tabellen), landet in `content/help/import-report-<datum>.md`.

## Export für KI / Suche

```bash
npm run help:export-ai -- --out dist/help-export --base-url https://instanz.example
```

Erzeugt `help-chunks.jsonl` (ein Abschnitt pro Zeile mit Titel, URL, Rollen, Tags – z. B. für Embeddings/RAG), `llms.txt` (Inhaltsverzeichnis) und `llms-full.txt` (alle Artikel als Text).
