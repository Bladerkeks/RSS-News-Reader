/** Zeichen 0x80–0x9F in Windows-1252; ISO-8859-1 hat dort Steuerzeichen, die in Feeds nie gemeint sind. */
const CP1252 = [
  '€',
  '\u0081',
  '‚',
  'ƒ',
  '„',
  '…',
  '†',
  '‡',
  'ˆ',
  '‰',
  'Š',
  '‹',
  'Œ',
  '\u008D',
  'Ž',
  '\u008F',
  '\u0090',
  '‘',
  '’',
  '“',
  '”',
  '•',
  '–',
  '—',
  '˜',
  '™',
  'š',
  '›',
  'œ',
  '\u009D',
  'ž',
  'Ÿ',
];

/** ISO-8859-15 unterscheidet sich von Latin-1 an acht Stellen. */
const LATIN9: Record<number, string> = {
  0xa4: '€',
  0xa6: 'Š',
  0xa8: 'š',
  0xb4: 'Ž',
  0xb8: 'ž',
  0xbc: 'Œ',
  0xbd: 'œ',
  0xbe: 'Ÿ',
};

export type Charset = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252' | 'iso-8859-15';

export function normalizeCharset(label: string | null | undefined): Charset | null {
  const name = (label ?? '')
    .trim()
    .toLowerCase()
    .replace(/^["']|["']$/g, '');
  if (name === '') return null;
  if (name === 'utf-8' || name === 'utf8') return 'utf-8';
  if (name === 'utf-16' || name === 'utf-16le') return 'utf-16le';
  if (name === 'utf-16be') return 'utf-16be';
  if (name === 'iso-8859-15' || name === 'latin9') return 'iso-8859-15';
  // Browser behandeln Latin-1 als Windows-1252, Feeds meinen praktisch immer Letzteres.
  if (/^(iso-8859-1|latin1|latin-1|us-ascii|ascii|windows-1252|cp1252)$/.test(name)) {
    return 'windows-1252';
  }
  return null;
}

export function detectCharset(bytes: Uint8Array, contentType: string | null): Charset {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  const header = /charset\s*=\s*([^;\s]+)/i.exec(contentType ?? '')?.[1];
  const fromHeader = normalizeCharset(header);
  if (fromHeader) return fromHeader;
  const head = decodeLatin(bytes.subarray(0, 300), 'windows-1252');
  const declared = /<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(head)?.[1];
  const fromXml = normalizeCharset(declared);
  if (fromXml) return fromXml;
  const meta = /<meta[^>]*charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1];
  return normalizeCharset(meta) ?? 'utf-8';
}

function decodeLatin(bytes: Uint8Array, charset: 'windows-1252' | 'iso-8859-15'): string {
  let text = '';
  for (const byte of bytes) {
    if (byte >= 0x80 && byte <= 0x9f && charset === 'windows-1252') {
      text += CP1252[byte - 0x80];
    } else if (charset === 'iso-8859-15' && LATIN9[byte]) {
      text += LATIN9[byte];
    } else {
      text += String.fromCharCode(byte);
    }
  }
  return text;
}

function decodeUtf16(bytes: Uint8Array, littleEndian: boolean): string {
  let text = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const low = bytes[littleEndian ? i : i + 1] ?? 0;
    const high = bytes[littleEndian ? i + 1 : i] ?? 0;
    text += String.fromCharCode((high << 8) | low);
  }
  return text;
}

/** Wandelt die Antwort eines Servers in Text um und erkennt dabei den Zeichensatz selbst. */
export function decodeBody(bytes: Uint8Array, contentType: string | null): string {
  const charset = detectCharset(bytes, contentType);
  const text =
    charset === 'utf-16le'
      ? decodeUtf16(bytes, true)
      : charset === 'utf-16be'
        ? decodeUtf16(bytes, false)
        : charset === 'utf-8'
          ? new TextDecoder('utf-8').decode(bytes)
          : decodeLatin(bytes, charset);
  return text.replace(/^﻿/, '');
}
