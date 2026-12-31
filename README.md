# RSS News Reader

RSS-Reader für Android (Handy und Tablet), in Entwicklung. News erscheinen als Textkacheln in Kategorien und werden per Swipe bewertet: rechts in die Leseliste, links ausblenden. Aus den Bewertungen lernt die App, was interessant ist. Alles bleibt lokal auf dem Gerät.

## Installieren

[**Neueste Version herunterladen**](https://github.com/Bladerkeks/RSS-News-Reader/releases/latest): unter „Assets“ die `.apk` auf dem Android-Gerät öffnen und die Installation erlauben.

## Stand

| Teil | Status |
|---|---|
| [`prototype/`](prototype/) | Klickbarer Prototyp mit erfundenen Beispiel-News, läuft im Browser |
| [`app/`](app/) | Android-App mit echtem RSS-Abruf (Expo, React Native, TypeScript, SQLite) |

Aufbau, Start und Tests des Prototyps stehen in [`prototype/README.md`](prototype/README.md), die der App in [`app/README.md`](app/README.md). Die CI baut bei jedem Push eine installierbare APK und legt sie als Artefakt ab; auf `main` entsteht daraus zusätzlich ein Release.
