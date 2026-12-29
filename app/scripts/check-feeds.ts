/**
 * Ruft alle Startvorschläge einmal echt ab und liest sie mit dem Parser der App.
 * Aufruf: npm run check:feeds [-- --save <Ordner>]  (speichert die Rohdaten als Beispieldateien)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { suggestions } from '../src/data/suggestedSources.ts';
import { refreshSources } from '../src/feeds/refresh.ts';

const saveIndex = process.argv.indexOf('--save');
const saveDir = saveIndex === -1 ? null : process.argv[saveIndex + 1];

const now = Date.now();
let raw: { id: string; text: string }[] = [];
const recordingFetch: typeof fetch = async (url, init) => {
  const response = await fetch(url, init);
  if (saveDir && response.ok) {
    const copy = await response.clone().arrayBuffer();
    raw.push({ id: String(url), text: Buffer.from(copy).toString('base64') });
  }
  return response;
};

const summary = await refreshSources(
  suggestions.sources,
  {},
  { fetch: recordingFetch, now: () => now, timeoutMs: 20_000 },
);

let broken = 0;
for (const { source, outcome } of summary.outcomes) {
  if (outcome.kind === 'ok') {
    const newest = Math.max(0, ...outcome.articles.map((article) => article.publishedAt));
    const ageDays = ((now - newest) / 86_400_000).toFixed(1);
    const empty = outcome.articles.filter((article) => !article.summary).length;
    const flag = outcome.articles.length === 0 ? 'LEER' : 'ok  ';
    if (outcome.articles.length === 0) broken += 1;
    console.log(
      `${flag} ${source.name.padEnd(24)} ${String(outcome.articles.length).padStart(3)} Artikel, ` +
        `neuester vor ${ageDays} Tagen, ${empty} ohne Anriss, ETag ${outcome.info.etag ? 'ja' : 'nein'}`,
    );
  } else {
    broken += 1;
    console.log(
      `FEHL ${source.name.padEnd(24)} ${source.url}: ${outcome.kind === 'error' ? outcome.message : ''}`,
    );
  }
}
console.log(
  `\n${suggestions.sources.length - broken} von ${suggestions.sources.length} Feeds gelesen`,
);

if (saveDir) {
  mkdirSync(saveDir, { recursive: true });
  writeFileSync(`${saveDir}/raw.json`, JSON.stringify(raw));
  raw = [];
}
process.exitCode = broken === 0 ? 0 : 1;
