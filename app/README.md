# RSS News Reader: Android-App

Echte App für Android (Handy und Tablet) mit Expo, React Native und TypeScript. Alles bleibt lokal auf dem Gerät: SQLite als Speicher, kein Server, kein Login. Der klickbare [Prototyp](../prototype/README.md) zeigt das Konzept mit erfundenen Daten.

## Starten

Voraussetzungen: Node.js ab 22.18, für die APK zusätzlich JDK 17 oder 21 und das Android SDK (`ANDROID_HOME`).

```bash
npm install
npm run check        # Formatierung, Typen, Unit-Tests
npm run check:feeds  # ruft alle Startvorschläge einmal echt ab (braucht Internet)
```

APK bauen und auf ein Gerät oder einen Emulator bringen:

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
adb install -r app/build/outputs/apk/release/app-release.apk
```

**Windows:** Die nativen Bibliotheken erzeugen Dateipfade über 260 Zeichen. Ohne aktivierte „Lange Pfade“ (`LongPathsEnabled` in der Registry, braucht Administratorrechte) bricht der lokale Gradle-Build in `react-native-safe-area-context` mit „Filename longer than 260 characters“ ab. Das gilt für React Native allgemein; auf Linux und in der CI tritt es nicht auf.

`-PreactNativeArchitectures=arm64-v8a,x86_64` beschränkt den Build auf die gewünschten Prozessoren und spart Zeit. Die Release-APK ist mit dem Debug-Schlüssel signiert: auf Handy und Tablet installierbar, aber nicht für den Play Store gedacht. Die CI baut sie bei jedem Push und legt sie als Artefakt `rss-news-reader-apk` zum Download ab. Dabei wird die Laufnummer der CI zur Versionsnummer (`0.1.<Lauf>`, auch als `versionCode`). Die App zeigt sie unten in „Quellen“ an.

Die Ordner `android/` und `ios/` werden aus `app.json` erzeugt und nicht eingecheckt. Native Einstellungen gehören in `app.json`.

## Aufbau

| Ordner           | Aufgabe                                                                                                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/domain`     | Fachlogik aus dem Prototyp: Ranking, Suche, Sortierung, Abrufregeln, OPML-Plan. Reine Funktionen, die Uhrzeit wird übergeben |
| `src/state`      | Zustand und Reducer, Auswahl im Seitenmenü, `useAppStore` (Speicher + Datenbank)                                             |
| `src/feeds`      | RSS 2.0, Atom und RDF lesen, Zeichensätze, Datumsangaben, HTML bereinigen, Feed-Suche, schonender Abruf, OPML                |
| `src/db`         | SQLite: Schema mit Migrationen, `Repository` (laden und Änderungen schreiben)                                                |
| `src/app`        | Verbindung von Abrufplan, Netzwerk und Dateien                                                                               |
| `src/background` | Hintergrund-Aktualisierung über WorkManager (`expo-background-task`)                                                         |
| `src/ui`         | Oberfläche in React Native                                                                                                   |
| `tests`          | Unit-Tests mit gespeicherten Beispieldateien in `tests/fixtures`                                                             |
| `scripts`        | `check-feeds.ts`: alle Startvorschläge echt abrufen                                                                          |

Abhängigkeiten zeigen nur nach innen: `ui` → `app`/`state` → `feeds`/`db` → `domain`. `domain`, `feeds` und `db/repository` kennen weder React noch Expo und laufen deshalb in den Unit-Tests direkt unter Node (`node:sqlite` statt `expo-sqlite`).

## Verhalten

- **Abruf:** Beim Start der App und beim Herunterziehen immer, mit jeder Verbindung. Beim Zurückkehren aus einem Artikel oder einer anderen App bleibt die Liste unverändert; was der Hintergrund geholt hat, erscheint beim nächsten Start oder Herunterziehen. Im Hintergrund stündlich (einstellbar) bei WLAN oder mit jeder Verbindung. Ohne Signal passiert nichts. Bedingte Abrufe mit ETag und Last-Modified, 15 s Zeitlimit, 5 MB Obergrenze, höchstens vier Feeds gleichzeitig. Ein defekter Feed hält die anderen nicht auf.
- **Hinzufügen:** Man gibt eine Webseite oder Feed-Adresse ein. Die App prüft zuerst, ob es ein Feed ist, sucht sonst `<link rel="alternate">` und zuletzt übliche Pfade wie `/feed`.
- **Ranking:** „Für dich“ startet ab 50 Wischgesten mit mindestens 10 je Richtung (`DEFAULT_THRESHOLD`).
- **Aufräumen:** Artikel verschwinden nach 7 Tagen (einstellbar: 1, 3, 5 oder 7), außer in der Leseliste. Bewertungen bleiben als Lerngrundlage.
- **Defekte Quellen:** Nach drei Fehlern in Folge zeigt der News-Bildschirm einen Hinweis, die Quellenliste nennt den Grund.

## Bekannte Grenzen

- Die Artikel öffnen in den Chrome Custom Tabs: Das ist der Browser innerhalb der App, aber Chrome liefert ihn. Eine „In die Leseliste“-Taste im Browser gibt es dort nicht.
- Android entscheidet, wann die Hintergrundaufgabe wirklich läuft (Energiesparmodus, Standby). Das Intervall ist ein frühester Zeitpunkt, kein Versprechen.
- Feeds ohne Datumsangaben bekommen die Abrufzeit als Datum.
- Klartext-Verkehr (`http://`) ist erlaubt, damit auch ältere Feeds funktionieren.
