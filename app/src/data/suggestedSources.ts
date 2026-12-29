import type { Category, Source } from '../domain/types.ts';

/**
 * Startvorschläge: geprüfte Auswahl aus https://www.rss-verzeichnis.de/ (Stand 29.12.2026).
 * Verwaiste und rein werbliche Einträge sind bewusst nicht dabei.
 */
const catalog: { id: string; name: string; sources: [name: string, url: string][] }[] = [
  { id: 'ai', name: 'AI', sources: [['AI News Pro', 'https://ainews.pro/rss.xml']] },
  {
    id: 'computer',
    name: 'Computer',
    sources: [
      ['heise online', 'https://www.heise.de/newsticker/heise.rdf'],
      ['ComputerBase', 'https://feeds2.feedburner.com/ComputerbaseNews'],
      ['WinFuture', 'https://static.winfuture.de/feeds/WinFuture-News-rss2.0.xml'],
      ['t3n', 'https://t3n.de/rss.xml'],
      ['PC-WELT', 'https://www.pcwelt.de/feed?story_types=news%2Cfeature'],
      ['NETZWELT', 'https://feeds.feedburner.com/netzwelt'],
    ],
  },
  {
    id: 'security',
    name: 'Sicherheit',
    sources: [['Security-Insider', 'https://www.security-insider.de/rss/news.xml']],
  },
  {
    id: 'gaming',
    name: 'Gaming',
    sources: [['PlayStation Info', 'https://www.playstationinfo.de/feed/']],
  },
  {
    id: 'news',
    name: 'Nachrichten',
    sources: [
      ['tagesschau.de', 'https://www.tagesschau.de/xml/rss2'],
      ['FAZ.NET', 'https://www.faz.net/rss/aktuell'],
      ['taz', 'https://taz.de/!p4608;rss/'],
      ['WELT', 'https://www.welt.de/?service=Rss'],
      ['ZEIT ONLINE', 'https://newsfeed.zeit.de/index'],
    ],
  },
  {
    id: 'sports',
    name: 'Sport',
    sources: [
      ['Sportschau', 'https://www.sportschau.de/index~rss2.xml'],
      ['SZ Sport', 'https://rss.sueddeutsche.de/rss/Sport'],
      ['SPIEGEL Fußball', 'https://www.spiegel.de/sport/fussball/index.rss'],
    ],
  },
  {
    id: 'cars',
    name: 'Auto & Motor',
    sources: [
      ['heise Autos', 'https://www.heise.de/autos/rss/news.rdf'],
      ['auto motor und sport', 'https://www.auto-motor-und-sport.de/rss/alle'],
    ],
  },
  {
    id: 'health',
    name: 'Gesundheit',
    sources: [
      ['Deutsches Ärzteblatt', 'https://www.aerzteblatt.de/rss/news.asp'],
      ['SPIEGEL Gesundheit', 'https://www.spiegel.de/gesundheit/index.rss'],
    ],
  },
  {
    id: 'travel',
    name: 'Reise',
    sources: [
      ['SZ Reise', 'https://rss.sueddeutsche.de/rss/Reise'],
      ['reisereporter', 'https://www.reisereporter.de/arc/outboundfeeds/rss/'],
      ['Urlaubspiraten', 'https://www.urlaubspiraten.de/feed'],
    ],
  },
  {
    id: 'money',
    name: 'Geld & Börse',
    sources: [['4investors', 'https://www.4investors.de/xml/stocks_to_watch.rss.php']],
  },
  {
    id: 'leisure',
    name: 'Freizeit',
    sources: [
      ['KinoFans', 'https://kinofans.com/category/news/feed/'],
      ['1zu160.net Modellbahn', 'https://www.1zu160.net/rss/rss.xml'],
      ['Bastelstars', 'https://www.bastelstars.de/feed/'],
      ['HundeNachrichten', 'https://www.hundenachrichten.de/feed'],
    ],
  },
];

export interface Suggestions {
  categories: Category[];
  sources: Source[];
}

export const suggestions: Suggestions = {
  categories: catalog.map(({ id, name }) => ({ id, name })),
  sources: catalog.flatMap(({ id: categoryId, sources }) =>
    sources.map(([name, url]) => ({ id: `suggested:${url}`, categoryId, name, url })),
  ),
};
