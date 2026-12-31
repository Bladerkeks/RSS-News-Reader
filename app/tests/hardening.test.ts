import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_IMPORT_FEEDS, planImport } from '../src/domain/opmlImport.ts';
import { parseSourceUrl } from '../src/domain/sourceUrl.ts';
import { readText } from '../src/feeds/fetcher.ts';
import { htmlToText } from '../src/feeds/html.ts';
import { exportOpml, MAX_NAME_LENGTH, parseOpml } from '../src/feeds/opml.ts';
import { MAX_ARTICLES_PER_FEED, parseFeed } from '../src/feeds/parser.ts';

const opml = (body: string) => `<opml><body>${body}</body></opml>`;

test('liest numerische Zeichenverweise und greift bei leerem Titel zum Text', () => {
  const [group] = parseOpml(
    opml(
      '<outline title="" text="B&#252;ro &#x27;x&#x27; &amp; Co" xmlUrl="https://a.example/?a=1&#38;b=2"/>',
    ),
  );
  assert.deepEqual(group?.feeds, [{ name: "Büro 'x' & Co", url: 'https://a.example/?a=1&b=2' }]);
});

test('kürzt überlange Namen beim Import', () => {
  const [group] = parseOpml(
    opml(`<outline text="${'x'.repeat(5000)}" xmlUrl="https://a.example"/>`),
  );
  assert.equal(group?.feeds[0]?.name.length, MAX_NAME_LENGTH);
});

test('exportiert auch mit Steuerzeichen im Namen gültiges XML', () => {
  const xml = exportOpml(
    [{ id: 'c', name: 'K\u0001at\nalog' }],
    [{ id: 's', categoryId: 'c', name: 'N\u0000ame', url: 'https://a.example/' }],
    0,
  );
  assert.doesNotMatch(xml, /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
  assert.equal(parseOpml(xml)[0]?.name, 'Kat alog');
  assert.equal(parseOpml(xml)[0]?.feeds[0]?.name, 'Name');
});

test('begrenzt die Zahl der importierten Quellen und überlange Adressen', () => {
  const feeds = Array.from({ length: MAX_IMPORT_FEEDS + 5 }, (_, i) => ({
    name: `F${i}`,
    url: `https://a.example/${i}`,
  }));
  let id = 0;
  const plan = planImport([{ name: 'G', feeds }], [], () => String(id++));
  assert.equal(plan.sources.length, MAX_IMPORT_FEEDS);
  assert.equal(plan.skipped, 5);
  assert.equal(parseSourceUrl(`https://a.example/${'x'.repeat(3000)}`, []).ok, false);
});

test('hängt nicht an kaputtem HTML', () => {
  const start = Date.now();
  htmlToText('<!--'.repeat(200_000));
  htmlToText('<script '.repeat(100_000));
  assert.ok(Date.now() - start < 3_000);
});

test('übernimmt aus riesigen Feeds nur die neuesten Einträge', () => {
  const items = Array.from(
    { length: 800 },
    (_, i) =>
      `<item><title>T${i}</title><pubDate>${new Date(i * 60_000).toUTCString()}</pubDate></item>`,
  );
  const { articles } = parseFeed(`<rss><channel>${items.join('')}</channel></rss>`, {
    sourceId: 's',
    baseUrl: 'https://a.example',
    now: Date.now(),
  });
  assert.equal(articles.length, MAX_ARTICLES_PER_FEED);
  assert.equal(articles[0]?.title, 'T799');
});

test('gibt auf, wenn der Inhalt nie ankommt', async () => {
  const stalled = new Response(new ReadableStream({ start() {} }));
  await assert.rejects(readText(stalled, 20), { name: 'AbortError' });
});
