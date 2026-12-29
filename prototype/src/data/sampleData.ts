import { STATE_VERSION } from '../state/appState.ts';
import type { AppState } from '../state/appState.ts';
import type { Article, Category, Source } from '../domain/types.ts';
import type { FeedGateway } from './feedGateway.ts';

const HOUR_MS = 3_600_000;
const FETCH_DELAY_MS = 500;

const categories: Category[] = [
  { id: 'ai', name: 'AI' },
  { id: 'computer', name: 'Computer' },
  { id: 'security', name: 'Sicherheit' },
  { id: 'gaming', name: 'Gaming' },
];

/** Alle Quellen und Meldungen sind erfunden. */
const sources: Source[] = [
  ['modellwerk', 'ai', 'Modellwerk'],
  ['neuronal', 'ai', 'Neuronal'],
  ['platine', 'computer', 'Platine'],
  ['kernelpost', 'computer', 'Kernelpost'],
  ['schlossblatt', 'security', 'Schlossblatt'],
  ['alarmstufe', 'security', 'Alarmstufe'],
  ['pixelkurier', 'gaming', 'Pixelkurier'],
  ['koopcouch', 'gaming', 'Koop-Couch'],
].map(([id = '', categoryId = '', name = '']) => ({
  id,
  categoryId,
  name,
  url: `https://${id}.example/feed`,
}));

type Sample = [sourceId: string, ageHours: number, title: string, summary: string];

const samples: Sample[] = [
  [
    'modellwerk',
    0.4,
    'Kleines Sprachmodell läuft komplett auf dem Handy',
    'Entwickler zeigen einen Assistenten, der ohne Internet antwortet und dabei kaum Akku braucht. Im Test formulierte er E-Mails und fasste kurze Texte zusammen. Bei Fachfragen lag er öfter daneben als große Modelle. Für ältere Geräte ist noch keine Version geplant.',
  ],
  [
    'schlossblatt',
    0.7,
    'Sicherheitslücke in beliebten Heimroutern entdeckt',
    'Angreifer können die Verwaltungsseite übernehmen. Ein Update steht bereit. Betroffen sind Geräte, deren Oberfläche aus dem Internet erreichbar ist. Wer den Fernzugriff abschaltet, ist vorerst geschützt. Das Update muss von Hand gestartet werden.',
  ],
  [
    'pixelkurier',
    1.1,
    'Aufbauspiel lässt ganze Städte auf Walen entstehen',
    'Die Demo zeigt, wie Straßen und Häuser auf dem Rücken der Tiere mitwandern. Wächst die Stadt zu schwer, taucht der Wal ab und flutet die unteren Viertel. Das zwingt zu klugem Planen statt schnellem Wachstum. Die Demo dauert etwa zwei Stunden.',
  ],
  [
    'platine',
    1.5,
    'Lüfterloser Mini-PC im Dauertest',
    'Der kleine Rechner bleibt still, wird unter Last aber spürbar langsamer. Nach rund zwanzig Minuten drosselt er den Takt deutlich. Für Büro, Streaming und einen kleinen Heimserver reicht das. Wer Videos schneidet, sollte ein Modell mit Lüfter nehmen.',
  ],
  [
    'neuronal',
    2,
    'Wie KI-Agenten Aufgaben unter sich aufteilen',
    'Ein Forschungsteam vergleicht drei Wege, mehrere Agenten an einem Projekt arbeiten zu lassen. Am besten schnitt ein Aufbau ab, bei dem ein Agent plant und die anderen prüfen. Ohne klare Rollen machten die Agenten vieles doppelt. Bei kleinen Aufgaben war ein einzelner Agent schneller.',
  ],
  [
    'alarmstufe',
    2.4,
    'Phishing-Welle tarnt sich als Paketbenachrichtigung',
    'Die Nachrichten wirken echt. An diesen drei Merkmalen lassen sie sich erkennen. Verdächtig sind kurze Fristen, fremde Absender und kleine Nachzahlungen. Der Link führt auf eine nachgebaute Bezahlseite. Wer schon Daten eingegeben hat, sollte sofort die Bank anrufen.',
  ],
  [
    'koopcouch',
    3,
    'Fünf Koop-Spiele für einen langen Winterabend',
    'Vom ruhigen Puzzle bis zur chaotischen Küche: Titel für zwei bis vier Personen. Zwei Titel laufen auch auf älterer Hardware flüssig. Drei lassen sich mit nur einem gekauften Exemplar gemeinsam online spielen. Für jüngere Mitspieler ist das Puzzle die beste Wahl.',
  ],
  [
    'kernelpost',
    3.5,
    'Linux-Desktop bekommt überarbeitete Fensterverwaltung',
    'Fenster lassen sich künftig in festen Bereichen anordnen und als Gruppe speichern. Beim Wechsel an einen zweiten Monitor bleiben die Gruppen erhalten. Bisher brauchte man dafür Erweiterungen, die nach Updates oft ausfielen. Eine Testversion ist verfügbar.',
  ],
  [
    'modellwerk',
    4,
    'Bildmodell erklärt, warum es etwas erkennt',
    'Eine neue Ansicht markiert die Bildbereiche, die für die Antwort entscheidend waren. So fiel im Test auf, dass es Boote vor allem am Wasser erkannte. Solche Fehlschlüsse lassen sich nun gezielt beheben. Die Berechnung dauert allerdings doppelt so lange.',
  ],
  [
    'schlossblatt',
    5,
    'Passkeys im Alltag: Was beim Gerätewechsel passiert',
    'Der Umzug klappt meist gut, bei gemischten Systemen gibt es aber Hürden. Innerhalb eines Herstellers wandern die Schlüssel automatisch mit. Beim Wechsel zu einem anderen hilft ein unabhängiger Passwortmanager. Ein zweiter Anmeldeweg sollte immer eingerichtet sein.',
  ],
  [
    'pixelkurier',
    5.5,
    'Rollenspiel verzichtet ganz auf Kämpfe',
    'Konflikte werden nur im Gespräch gelöst. Das funktioniert überraschend gut. Jede Figur merkt sich Lügen und gebrochene Versprechen. Dadurch verlaufen spätere Kapitel spürbar anders. Wer schnelle Action sucht, wird hier nicht glücklich.',
  ],
  [
    'platine',
    6,
    'Neue Speicherriegel im Vergleich',
    'Mehr Takt bringt in Spielen wenig, beim Entpacken großer Archive dagegen viel. Der Aufpreis für die schnellsten Riegel lohnt sich nur selten. Wichtiger ist, dass zwei gleiche Module stecken. Auf einigen Boards liefen vier Riegel nur mit gesenktem Takt.',
  ],
  [
    'neuronal',
    7,
    'Sprachmodell hilft beim Entziffern alter Handschriften',
    'Archive testen das Verfahren an Briefen aus dem 18. Jahrhundert. Rund neun von zehn Wörtern stimmten im ersten Durchlauf. Namen und Abkürzungen müssen Menschen weiter nachprüfen. Bald sollen auch Kirchenbücher folgen.',
  ],
  [
    'alarmstufe',
    8,
    'Backup vergessen: So hilft ein fester Wochenplan',
    'Mit drei Kopien an zwei Orten sind private Daten gut geschützt. Sonntags sichert ein Skript auf die externe Platte, einmal im Monat wandert eine Kopie außer Haus. Entscheidend ist der Test, ob sich die Daten auch zurückspielen lassen.',
  ],
  [
    'koopcouch',
    9,
    'Retro-Konsole zum Selberbauen',
    'Der Bausatz kommt mit Gehäuse, Platine und einer gut erklärten Anleitung. Für den Zusammenbau reichen ein Lötkolben und ein Nachmittag. Eigene Spiele kommen über eine Speicherkarte aufs Gerät. Der Akku hält etwa sechs Stunden.',
  ],
  [
    'kernelpost',
    10,
    'Dateimanager sucht jetzt auch in Bildern nach Text',
    'Die Erkennung läuft lokal und kann pro Ordner abgeschaltet werden. Rechnungen und Screenshots tauchen dadurch in der normalen Suche auf. Der erste Durchlauf dauert bei großen Sammlungen mehrere Stunden. Handschrift erkennt das Programm nicht.',
  ],
  [
    'modellwerk',
    12,
    'Trainingsdaten sparen: Weniger Beispiele, besseres Ergebnis',
    'Sorgfältig ausgewählte Daten schlagen in einem Versuch die zehnfache Menge. Aussortiert wurden vor allem Dubletten und widersprüchliche Beispiele. Das Training kostete dadurch nur einen Bruchteil. Ob das auch bei sehr großen Modellen klappt, ist offen.',
  ],
  [
    'schlossblatt',
    14,
    'Passwortmanager im Test: Worauf es ankommt',
    'Entscheidend sind Export, Notfallzugang und eine verständliche Bedienung. Zwei Programme erlaubten keinen vollständigen Export und fielen durch. Kostenlose Varianten genügen für Einzelpersonen meist. Familien profitieren von geteilten Tresoren.',
  ],
  [
    'pixelkurier',
    16,
    'Rennspiel mit handgezeichneten Strecken',
    'Jede Kurve stammt aus einem Skizzenbuch. Das Fahrgefühl ist trotzdem präzise. Regen lässt die Tinte verlaufen und verändert die Ideallinie. Zehn Strecken sind zum Start dabei, ein Editor soll folgen. Mit Lenkrad steuert es sich noch etwas schwammig.',
  ],
  [
    'platine',
    18,
    'Mechanische Tastatur mit austauschbaren Schaltern',
    'Wer selbst lötet, spart Geld. Wer nicht löten möchte, steckt die Schalter einfach um. Drei Schaltertypen liegen zum Ausprobieren bei. Die Belegung lässt sich ohne Zusatzprogramm ändern. Im Großraumbüro ist nur die leise Variante zu empfehlen.',
  ],
  [
    'neuronal',
    20,
    'KI im Kundendienst: Wann der Mensch übernehmen sollte',
    'Eine Auswertung zeigt, an welchen Stellen automatische Antworten scheitern. Probleme gab es vor allem bei Beschwerden und Sonderfällen. Zufriedener waren Kunden, wenn sie jederzeit einen Menschen erreichen konnten. Reine Statusfragen klappten dagegen gut.',
  ],
  [
    'alarmstufe',
    22,
    'Smarte Türklingeln geben mehr preis als gedacht',
    'Ein Blick in die Einstellungen lohnt sich, vor allem bei geteilten Zugängen. Einige Modelle speichern Aufnahmen wochenlang beim Hersteller. Frühere Mitbewohner behalten oft unbemerkt Zugriff. Eine Liste zeigt, welche Schalter man prüfen sollte.',
  ],
  [
    'koopcouch',
    25,
    'Brettspiel-Klassiker kommt als Koop-Version',
    'Statt gegeneinander baut die Gruppe gemeinsam ein Straßennetz auf. Ereigniskarten sorgen für Zeitdruck, Absprachen sind ausdrücklich erlaubt. Eine Partie dauert rund 45 Minuten. Zu zweit fehlt etwas Spannung, ab drei Personen stimmt die Balance.',
  ],
  [
    'kernelpost',
    28,
    'Alter Laptop, neues Leben: Leichte Systeme im Überblick',
    'Schon mit wenig Arbeitsspeicher ist flüssiges Surfen möglich. Verglichen wurden vier Systeme auf einem zehn Jahre alten Gerät. Am meisten brachte der Einbau einer SSD. Ein System fiel wegen fehlender Updates durch.',
  ],
  [
    'modellwerk',
    31,
    'Offenes Modell übersetzt seltene Dialekte',
    'Freiwillige haben dafür mehrere tausend Sätze eingesprochen. Die Qualität schwankt je nach Region noch stark. Alle Aufnahmen dürfen frei weiterverwendet werden. Das Team sucht weitere Sprecherinnen und Sprecher.',
  ],
  [
    'schlossblatt',
    34,
    'Verschlüsselte Notizen auf mehreren Geräten nutzen',
    'Drei Ansätze im Vergleich, vom eigenen Server bis zur einfachen Datei. Am bequemsten war der fertige Dienst, am unabhängigsten die Datei im eigenen Speicher. Wer das Kennwort verliert, kommt in keinem Fall mehr an die Inhalte.',
  ],
  [
    'pixelkurier',
    38,
    'Entwicklerstudio öffnet sein Archiv',
    'Frühe Prototypen zeigen, wie anders ein bekanntes Abenteuer fast geworden wäre. Ursprünglich war die Hauptfigur ein Leuchtturmwärter. Zu sehen sind Skizzen, verworfene Musik und ein spielbarer Raum. Das Archiv bleibt dauerhaft kostenlos.',
  ],
  [
    'platine',
    42,
    'Grafikkarte undervolten: Leiser ohne Leistungsverlust',
    'Mit wenigen Handgriffen sinken Verbrauch und Temperatur deutlich. In kleinen Schritten senkt man die Spannung und prüft jeweils die Stabilität. Im Beispiel sank der Verbrauch um ein Fünftel. Stürzt ein Spiel ab, geht man einen Schritt zurück.',
  ],
  [
    'neuronal',
    46,
    'Roboterarm lernt Falten durch Zuschauen',
    'Nach 200 Videos legt er Hemden zusammen, an Socken scheitert er noch. Neue Stoffe erkennt er nach wenigen Versuchen. Für ein Hemd braucht er noch knapp zwei Minuten. Das Team veröffentlicht Baupläne und Videos für eigene Versuche.',
  ],
  [
    'alarmstufe',
    50,
    'Erpressungstrojaner trifft kleine Betriebe',
    'Oft reicht ein ungeschützter Fernzugang. Diese Einstellungen helfen. Eine Werkstatt berichtet, wie sie nach vier Tagen wieder arbeiten konnte. Gerettet hat sie eine Sicherung, die nicht am Netz hing. Lösegeld wurde nicht gezahlt.',
  ],
  [
    'koopcouch',
    55,
    'Couch-Koop feiert sein Comeback',
    'Immer mehr kleine Studios setzen wieder auf gemeinsames Spielen vor einem Bildschirm. Die Studios nennen kurze Runden und einfache Regeln als Rezept. Viele Titel erlauben, dass Freunde aus der Ferne zuschauen und einspringen. Drei Neuheiten werden vorgestellt.',
  ],
  [
    'kernelpost',
    60,
    'Terminal-Werkzeuge, die den Alltag erleichtern',
    'Von besserer Suche bis zur übersichtlichen Verlaufsanzeige. Alle sechs Programme lassen sich einzeln ausprobieren und wieder entfernen. Zu jedem gibt es ein kurzes Beispiel. Für den Einstieg empfiehlt sich die unscharfe Suche.',
  ],
];

const refreshBatches: Sample[][] = [
  [
    [
      'neuronal',
      0.1,
      'KI-Modell plant Stromverbrauch im Haushalt',
      'Im Versuch liefen Waschmaschine und Speicher meist dann, wenn die Sonne schien. Etwa ein Sechstel der Stromkosten fiel im Testhaushalt weg. Spontanes Kochen brachte den Plan regelmäßig durcheinander. Nötig sind Geräte, die sich fernsteuern lassen.',
    ],
    [
      'kernelpost',
      0.2,
      'Neuer Browser setzt auf senkrechte Tabs',
      'Gruppen lassen sich einklappen und auf andere Geräte mitnehmen. Selten genutzte Seiten legt er nach einer Stunde schlafen. Erweiterungen anderer Browser funktionieren größtenteils. Eine Version für Tablets ist angekündigt.',
    ],
  ],
  [
    [
      'alarmstufe',
      0.1,
      'Notfall-Update für verbreitete Büro-Software',
      'Schon das Öffnen eines Dokuments genügt für einen Angriff. Betroffen sind alle Versionen der letzten drei Jahre. Die Vorschau im Dateimanager reicht für den Angriff nicht aus. Das Update sollte noch heute eingespielt werden.',
    ],
    [
      'pixelkurier',
      0.3,
      'Überraschend veröffentlicht: Knobelspiel im Zeitraffer',
      'Jeder Zug lässt im Spiel einen ganzen Tag vergehen. Pflanzen wachsen, Schatten wandern und versperren alte Wege. Rund achtzig Rätsel sind enthalten. Wer feststeckt, bekommt abgestufte Hinweise.',
    ],
    [
      'modellwerk',
      0.4,
      'Sprachassistent versteht jetzt Zwischenrufe',
      'Unterbrechungen bringen das Modell nicht mehr aus dem Takt. Auch zwei Personen kann er im Gespräch auseinanderhalten. Bei lauter Musik im Hintergrund versagt das noch. Die Auswertung läuft auf dem Gerät.',
    ],
  ],
  [
    [
      'platine',
      0.1,
      'E-Ink-Monitor wird schneller',
      'Für Texte reicht das Tempo gut, Videos bleiben eine Notlösung. Beim Scrollen bleiben nur noch schwache Schatten zurück. Das Display ist auch in der Sonne gut lesbar. Der Preis liegt deutlich über dem eines normalen Bildschirms.',
    ],
  ],
];

function toArticle([sourceId, ageHours, title, summary]: Sample, id: string, now: number): Article {
  return {
    id,
    sourceId,
    title,
    summary,
    url: `https://${sourceId}.example/news/${id}`,
    publishedAt: now - ageHours * HOUR_MS,
  };
}

export function createSampleState(now: number): AppState {
  return {
    version: STATE_VERSION,
    categories,
    sources,
    articles: samples.map((sample, index) => toArticle(sample, `s${index}`, now)),
    status: {},
    readIds: [],
    ratings: [],
    settings: { backgroundRefresh: 'wifi', intervalHours: 1 },
    lastRefreshAt: now - HOUR_MS,
    refreshCount: 0,
    undo: null,
    simulation: { network: 'wifi', clockOffsetMs: 0 },
  };
}

const delay = () => new Promise((resolve) => setTimeout(resolve, FETCH_DELAY_MS));

export const sampleFeedGateway: FeedGateway = {
  async fetchNew(state, now) {
    await delay();
    const batchIndex = state.refreshCount;
    const active = new Set(state.sources.map((source) => source.id));
    return (refreshBatches[batchIndex] ?? [])
      .map((sample, index) => toArticle(sample, `r${batchIndex}-${index}`, now))
      .filter((article) => active.has(article.sourceId));
  },
  async fetchInitial(source, now) {
    await delay();
    return [1, 2].map((number) => ({
      id: `${source.id}-${number}`,
      sourceId: source.id,
      title: `Beispiel-News ${number} von ${source.name}`,
      summary:
        'Platzhalter im Prototyp. Die fertige App lädt hier die echten Meldungen der Quelle.',
      url: source.url,
      publishedAt: now - number * 0.05 * HOUR_MS,
    }));
  },
};

/** Ältere Speicherstände enthalten noch die früheren, kürzeren Beispieltexte. */
export function withCurrentSampleTexts(state: AppState): AppState {
  const texts = new Map<string, string>();
  samples.forEach((sample, index) => texts.set(`s${index}`, sample[3]));
  refreshBatches.forEach((batch, batchIndex) =>
    batch.forEach((sample, index) => texts.set(`r${batchIndex}-${index}`, sample[3])),
  );
  return {
    ...state,
    articles: state.articles.map((article) => ({
      ...article,
      summary: texts.get(article.id) ?? article.summary,
    })),
  };
}
