import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planImport } from '../src/domain/opmlImport.ts';
import { suggestions } from '../src/data/suggestedSources.ts';
import { exportOpml, OpmlError, parseOpml } from '../src/feeds/opml.ts';
import { appReducer } from '../src/state/appState.ts';
import { createState } from './fixtures.ts';

const sample = `<?xml version="1.0"?>
<opml version="2.0"><head><title>x</title></head><body>
  <outline text="Technik">
    <outline type="rss" text="heise &amp; Co" xmlUrl="https://www.heise.de/rss/heise.rdf"/>
    <outline type="rss" title="Golem" xmlUrl="https://rss.golem.de/rss.php?feed=RSS2.0"/>
  </outline>
  <outline type="rss" text="Lose Quelle" xmlUrl="https://lose.example/feed"/>
  <outline text="Leer"/>
  <outline text="Reddit"><outline type="rss" text="r/de" xmlUrl="https://www.reddit.com/r/de/.rss"/></outline>
</body></opml>`;

describe('OPML lesen', () => {
  it('bildet Gruppen und lose Feeds ab', () => {
    const groups = parseOpml(sample);
    assert.deepEqual(
      groups.map((group) => [group.name, group.feeds.map((feed) => feed.name)]),
      [
        ['Technik', ['heise & Co', 'Golem']],
        ['Reddit', ['r/de']],
        ['Importiert', ['Lose Quelle']],
      ],
    );
  });
  it('lehnt Nicht-OPML und Müll ab', () => {
    assert.throws(() => parseOpml('<rss/>'), OpmlError);
    assert.throws(() => parseOpml('<opml><head/></opml>'), OpmlError);
  });
});

describe('OPML importieren', () => {
  const ids = () => {
    let n = 0;
    return () => `n${++n}`;
  };
  it('überspringt Reddit und ungültige Adressen, legt sonst alles an', () => {
    const groups = [...parseOpml(sample), { name: 'Kaputt', feeds: [{ name: 'x', url: '???' }] }];
    const plan = planImport(groups, [], ids());
    assert.equal(plan.skipped, 2);
    assert.equal(plan.duplicates, 0);
    assert.deepEqual(
      plan.categories.map((category) => category.name),
      ['Technik', 'Importiert'],
    );
    assert.equal(plan.sources.length, 3);
  });
  it('führt Vorhandenes zusammen, statt es doppelt anzulegen', () => {
    const state = createState();
    const plan = planImport(
      [
        {
          name: 'ai',
          feeds: [
            { name: 'Neu', url: 'https://neu.example/feed' },
            { name: 'Alt', url: 'modellwerk.example/feed' },
          ],
        },
      ],
      state.sources,
      ids(),
    );
    const next = appReducer(state, {
      type: 'sourcesImported',
      categories: plan.categories,
      sources: plan.sources,
    });
    assert.equal(
      next.categories.length,
      state.categories.length,
      'Kategorie „AI“ wird wiederverwendet',
    );
    assert.equal(next.sources.length, state.sources.length + 1);
    assert.equal(next.sources.at(-1)?.categoryId, 'ai');
    assert.equal(next.hasSuggestions, undefined);
    assert.equal(plan.duplicates, 1);
    assert.equal(plan.skipped, 0);
  });
  it('merkt sich die Webseite je Quelle', () => {
    const xml = `<opml><body><outline text="A" xmlUrl="https://a.example/feed" htmlUrl="https://a.example/"/></body></opml>`;
    const plan = planImport(parseOpml(xml), [], ids());
    assert.deepEqual(plan.siteUrls, { [plan.sources[0]?.id ?? '']: 'https://a.example/' });
  });
});

describe('OPML Export', () => {
  it('schreibt Kategorien und Quellen und übersteht eine Runde hin und zurück', () => {
    const state = appReducer(createState({ categories: [], sources: [] }), {
      type: 'suggestionsAdded',
      ...suggestions,
    });
    const xml = exportOpml(state.categories, state.sources, Date.UTC(2026, 11, 29));
    const groups = parseOpml(xml);
    assert.equal(groups.length, state.categories.length);
    assert.equal(groups.flatMap((group) => group.feeds).length, state.sources.length);
    const feed = groups.find((group) => group.name === 'Geld & Börse')?.feeds[0];
    assert.equal(feed?.url, 'https://www.4investors.de/xml/stocks_to_watch.rss.php');
  });
  it('maskiert Sonderzeichen und exportiert auch leere Kategorien', () => {
    const xml = exportOpml([{ id: 'c', name: 'A "B" <C>' }], [], 0);
    assert.ok(xml.includes('text="A &quot;B&quot; &lt;C&gt;"'));
    assert.doesNotThrow(() => parseOpml(xml));
  });
});
