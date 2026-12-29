const UMLAUTS: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[äöüß]/g, (char) => UMLAUTS[char] ?? char)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

export function tokenize(text: string): string[] {
  return normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

const STOP_WORDS = new Set(
  tokenize(
    `aber alle allem allen aller alles als also am an auch auf aus bei beim bis da damit dann das dass dem den der
    des die dies diese diesem diesen dieser dieses doch dort durch ein eine einem einen einer eines er erst es
    etwas für gegen gibt hat haben hier ihr ihre im immer in ins ist jetzt kann kein keine können man mehr mit muss
    nach neu neue neuen neuer neues nicht noch nun nur ob oder ohne sehr sein seine sich sie sind so soll statt über
    um und unter viel viele vom von vor war warum was weil wenn wer werden wie wieder wird wo zu zum zur zwei drei`,
  ),
);

/** Kurze Begriffe, die trotz ihrer Länge aussagekräftig sind. */
const SHORT_KEYWORDS = new Set(['ki', 'ai', 'vr', 'pc']);

export function extractKeywords(text: string): string[] {
  const words = tokenize(text).filter(
    (word) => SHORT_KEYWORDS.has(word) || (word.length >= 4 && !STOP_WORDS.has(word)),
  );
  return [...new Set(words)];
}
