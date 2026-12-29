# RSS Reader: Prototyp

Klickbarer Prototyp der geplanten Android-App mit erfundenen Beispiel-News. Er ruft noch keine echten Feeds ab.

Layout: unter 600 px Handy, bis 839 px Tablet hochkant (Seitenmenü über den News), ab 840 px Tablet quer (Seitenmenü daneben). Die Grenzen stehen in `src/ui/layout.ts`.

## Starten

Voraussetzung: Node.js ab 22.18.

```bash
npm install
npm run build      # erzeugt dist/index.html, im Browser öffnen
npm run check      # Formatierung, Typen, Unit-Tests
npx playwright install chromium
npm run test:e2e   # Bedienung im echten Browser
```

## Aufbau

| Ordner | Aufgabe | Für die Android-App |
|---|---|---|
| `src/domain` | Fachlogik: Ranking, Suche, Sortierung, Aktualisierungsregeln. Reine Funktionen | übernehmen |
| `src/state` | Zustand und alle Änderungen daran (Reducer), Speichern | Reducer übernehmen, Speicher durch SQLite ersetzen |
| `src/data` | Zugang zu News über die Schnittstelle `FeedGateway` | Beispieldaten durch echten RSS-Abruf ersetzen |
| `src/ui` | Oberfläche in React | mit React Native neu bauen |
| `tests` | Unit-Tests für Logik und Zustand | übernehmen |
| `e2e` | Bedienung im Browser | neu schreiben |

Regeln:

- Abhängigkeiten zeigen nur nach innen: `ui` → `data` → `state` → `domain`.
- `domain` kennt weder React noch Browser. Die Uhrzeit wird immer übergeben, damit Tests eindeutig sind.
- Code und Bezeichner sind englisch, Texte und Tests deutsch.

## Startvorschläge

`src/data/suggestedSources.ts` enthält eine geprüfte Auswahl aktiver Feeds aus <https://www.rss-verzeichnis.de/> (Stand 29.12.2026). Sie werden beim ersten Start angelegt und sind danach normale Kategorien und Quellen.

## Abweichungen vom Konzept

- Das Ranking startet nach 8 statt 50 Swipes (`src/ui/config.ts`), damit es schnell sichtbar wird.
- OPML-Import/-Export, Herunterziehen zum Aktualisieren und Hinweise bei defekten Quellen fehlen noch.
- Die Feed-Suche prüft nur die Adresse, sie sucht keinen echten Feed.
