import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { decodeBody } from '../src/feeds/charset.ts';
import { parseFeedDate } from '../src/feeds/date.ts';
import { findFeedLinks } from '../src/feeds/discover.ts';
import { htmlToText, truncate } from '../src/feeds/html.ts';
import { FeedParseError, parseFeed } from '../src/feeds/parser.ts';
import { originOf, resolveUrl } from '../src/feeds/url.ts';
import { NOW } from './fixtures.ts';

const bytes = (name: string) =>
  new Uint8Array(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));
const text = (name: string) => decodeBody(bytes(name), null);
const parse = (name: string, baseUrl = 'https://feed.example/feed.xml') =>
  parseFeed(text(name), { sourceId: 's', baseUrl, now: NOW });

describe('RSS 2.0', () => {
  const feed = parse('heise-rss.xml', 'https://www.heise.de/rss/heise.rdf');
  it('liest Titel, Link, Anriss und Datum', () => {
    assert.equal(feed.title, 'heise online News');
    assert.equal(feed.articles.length, 3);
    const [first] = feed.articles;
    assert.ok(first?.title.startsWith('heise-Angebot'));
    assert.ok(first?.url.startsWith('https://www.heise.de/news/'));
    assert.ok((first?.summary.length ?? 0) > 40);
    assert.ok((first?.publishedAt ?? 0) > Date.UTC(2026, 0, 1));
    assert.ok(!first?.summary.includes('<'));
  });
  it('vergibt stabile, eindeutige IDs über mehrere Abrufe', () => {
    const again = parse('heise-rss.xml', 'https://www.heise.de/rss/heise.rdf');
    assert.deepEqual(
      feed.articles.map((article) => article.id),
      again.articles.map((article) => article.id),
    );
    assert.equal(new Set(feed.articles.map((article) => article.id)).size, 3);
  });
});

describe('Atom', () => {
  it('liest Einträge mit alternate-Link und ignoriert self/hub', () => {
    const feed = parse('computerbase-atom.xml');
    assert.equal(feed.title, 'ComputerBase');
    assert.equal(feed.articles.length, 3);
    for (const article of feed.articles) {
      assert.match(article.url, /^https:\/\/www\.computerbase\.de\/news\//);
      assert.ok(article.title.length > 5);
    }
  });
});

describe('RDF (RSS 1.0)', () => {
  const feed = parse('rdf-1.0.xml');
  it('findet Einträge neben dem Kanal', () => {
    assert.equal(feed.title, 'RDF-Beispiel');
    assert.deepEqual(
      feed.articles.map((article) => article.title),
      ['Erster Eintrag', 'Zweiter Eintrag'],
    );
  });
  it('nimmt dc:date und fällt ohne Beschreibung auf content:encoded zurück', () => {
    assert.equal(feed.articles[0]?.publishedAt, Date.UTC(2026, 11, 29, 6, 30));
    assert.equal(feed.articles[1]?.summary, 'Nur Volltext vorhanden, formatiert.');
  });
});

describe('Unordentliche Feeds', () => {
  const feed = parse('messy-rss.xml', 'https://messy.example/feed');
  const byTitle = (title: string) => feed.articles.find((article) => article.title === title);

  it('entfernt Bilder, Tags und Blog-Zusätze aus dem Anriss', () => {
    const article = byTitle('Mit Bild & Umlauten: Grüße');
    assert.equal(
      article?.summary,
      'Das ist der "Anriss" mit Link und genug Text, damit er gewertet wird.',
    );
  });
  it('löst relative Links gegen den Feed auf', () => {
    assert.equal(byTitle('Mit Bild & Umlauten: Grüße')?.url, 'https://messy.example/artikel/1');
  });
  it('nimmt bei unlesbarem Datum die Abrufzeit', () => {
    assert.equal(byTitle('Kaputtes Datum')?.publishedAt, NOW);
  });
  it('kappt Daten in der Zukunft auf die Abrufzeit', () => {
    assert.equal(byTitle('Datum in der Zukunft')?.publishedAt, NOW);
  });
  it('liest „MEZ“ und doppelt maskiertes HTML, nutzt die guid als Link', () => {
    const article = byTitle('Doppelt maskiert');
    assert.equal(article?.publishedAt, Date.UTC(2026, 11, 29, 7));
    assert.equal(article?.url, 'https://messy.example/artikel/4');
    assert.ok(!article?.summary.includes('<') && !article?.summary.includes('&'));
  });
  it('führt Dubletten zusammen und überspringt leere Einträge', () => {
    assert.equal(feed.articles.length, 4);
    assert.equal(feed.articles.filter((a) => a.url.endsWith('/artikel/2')).length, 1);
  });
});

describe('Fehlerhafte Eingaben', () => {
  const options = { sourceId: 's', baseUrl: 'https://x.example/', now: NOW };
  it('lehnt Webseiten und Unsinn ab', () => {
    assert.throws(() => parseFeed(text('website.html'), options), FeedParseError);
    assert.throws(() => parseFeed('kein xml', options), FeedParseError);
    assert.throws(() => parseFeed('', options), FeedParseError);
  });
  it('liefert bei leerem Kanal eine leere Liste', () => {
    const feed = parseFeed(
      '<rss version="2.0"><channel><title>Leer</title></channel></rss>',
      options,
    );
    assert.deepEqual(feed.articles, []);
  });
});

describe('Zeichensätze', () => {
  it('liest ISO-8859-1 mit Euro-Zeichen aus der XML-Deklaration', () => {
    const feed = parseFeed(decodeBody(bytes('latin1.xml'), 'application/xml'), {
      sourceId: 's',
      baseUrl: 'https://latin.example/',
      now: NOW,
    });
    assert.equal(feed.title, 'Süddeutsche Größen');
    assert.equal(feed.articles[0]?.title, 'Äpfel für 5 €');
    assert.ok(feed.articles[0]?.summary.includes('Die Straße war gesperrt'));
  });
  it('bevorzugt den Zeichensatz aus dem HTTP-Header', () => {
    const latin = Uint8Array.of(0xfc);
    assert.equal(decodeBody(latin, 'text/xml; charset=ISO-8859-1'), 'ü');
    assert.equal(decodeBody(Uint8Array.of(0xc3, 0xbc), 'text/xml; charset=utf-8'), 'ü');
  });
  it('kennt UTF-8 mit BOM und UTF-16', () => {
    assert.equal(decodeBody(Uint8Array.of(0xef, 0xbb, 0xbf, 0x61), null), 'a');
    assert.equal(decodeBody(Uint8Array.of(0xff, 0xfe, 0x61, 0x00, 0xfc, 0x00), null), 'aü');
  });
});

describe('Datumsangaben', () => {
  const cases: [string, number | null][] = [
    ['Tue, 29 Dec 2026 08:00:00 +0100', Date.UTC(2026, 11, 29, 7)],
    ['Tue, 29 Dec 2026 08:00:00 GMT', Date.UTC(2026, 11, 29, 8)],
    ['29 Dec 2026 08:00 UT', Date.UTC(2026, 11, 29, 8)],
    ['Di, 29 Dez 2026 08:00:00 MESZ', Date.UTC(2026, 11, 29, 6)],
    ['Tue, 29 Dec 26 08:00:00 -0500', Date.UTC(2026, 11, 29, 13)],
    ['2026-12-29T08:00:00Z', Date.UTC(2026, 11, 29, 8)],
    ['2026-12-29T08:00:00.123+01:00', Date.UTC(2026, 11, 29, 7)],
    ['2026-12-29 08:00:00', Date.UTC(2026, 11, 29, 8)],
    ['2026-12-29', Date.UTC(2026, 11, 29)],
    ['2026-02-31T08:00:00Z', null],
    ['Tue, 32 Dec 2026 08:00:00 GMT', null],
    ['gestern', null],
    ['', null],
  ];
  for (const [input, expected] of cases) {
    it(`liest „${input}“`, () => assert.equal(parseFeedDate(input), expected));
  }
});

describe('HTML zu Text', () => {
  it('entfernt Skripte, Stile und Kommentare samt Inhalt', () => {
    assert.equal(htmlToText('a<script>x()</script><style>p{}</style><!-- c -->b'), 'a b');
  });
  it('dekodiert benannte und numerische Entitäten', () => {
    assert.equal(
      htmlToText('Tom &amp; Jerry &#8211; &#x20AC;5 &auml;&nbsp;&unbekannt;'),
      'Tom & Jerry – €5 ä &unbekannt;',
    );
  });
  it('lässt Platzhalter für leere Werte und CDATA-Reste verschwinden', () => {
    assert.equal(htmlToText('<a href="x"><img src="y"></a> None'), '');
    assert.equal(htmlToText('null'), '');
    assert.equal(htmlToText('Nicht None, sondern echt'), 'Nicht None, sondern echt');
    assert.equal(
      htmlToText('tagesschau in 100 Sekunden[mehr] ]]>'),
      'tagesschau in 100 Sekunden[mehr]',
    );
  });
  it('kürzt an Wortgrenzen', () => {
    assert.equal(truncate('eins zwei drei vier', 12), 'eins zwei…');
    assert.equal(truncate('kurz', 12), 'kurz');
  });
});

describe('Adressen', () => {
  const base = 'https://www.example.org/a/b/feed.xml?x=1';
  it('löst relative Adressen auf', () => {
    assert.equal(resolveUrl('/news', base), 'https://www.example.org/news');
    assert.equal(resolveUrl('c.html', base), 'https://www.example.org/a/b/c.html');
    assert.equal(resolveUrl('../c.html?q=2', base), 'https://www.example.org/a/c.html?q=2');
    assert.equal(resolveUrl('//cdn.example/x', base), 'https://cdn.example/x');
    assert.equal(resolveUrl('https://andere.example/', base), 'https://andere.example/');
  });
  it('verwirft fremde Schemata', () => {
    assert.equal(resolveUrl('javascript:alert(1)', base), null);
    assert.equal(resolveUrl('mailto:a@b.de', base), null);
    assert.equal(resolveUrl('', base), null);
  });
  it('liefert den Ursprung', () => {
    assert.equal(originOf(base), 'https://www.example.org');
    assert.equal(originOf('kein url'), null);
  });
});

describe('Feed-Suche auf Webseiten', () => {
  const links = findFeedLinks(text('website.html'), 'https://example.test/start/');
  it('findet alternate-Links mit Feed-Typ, auch mit einfachen Anführungszeichen', () => {
    assert.deepEqual(links, [
      { url: 'https://example.test/feeds/news.xml', title: 'Beispiel & Co. News' },
      { url: 'https://example.test/atom.xml', title: null },
    ]);
  });
});
