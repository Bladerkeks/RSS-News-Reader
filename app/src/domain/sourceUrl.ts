import type { Source } from './types.ts';

export type SourceUrlResult =
  | { ok: true; url: string; name: string }
  | { ok: false; reason: 'invalid' | 'duplicate' | 'reddit' };

/** Macht aus einer Eingabe wie „heise.de“ eine vollständige Adresse. */
export function parseSourceUrl(input: string, existing: readonly Source[]): SourceUrlResult {
  const trimmed = input.trim();
  if (trimmed.length > 2_000) return { ok: false, reason: 'invalid' };
  if (/^\/?r\/\w+\/?$/i.test(trimmed)) return { ok: false, reason: 'reddit' };
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const isWeb = parsed.protocol === 'https:' || parsed.protocol === 'http:';
  if (!isWeb || !/^[^.]+(\.[^.]+)+$/.test(parsed.hostname)) return { ok: false, reason: 'invalid' };
  // Reddit hat seine RSS-Feeds im November 2026 abgeschaltet.
  if (/(^|\.)reddit\.com$/i.test(parsed.hostname)) return { ok: false, reason: 'reddit' };

  const key = comparableUrl(parsed.href);
  if (existing.some((source) => comparableUrl(source.url) === key)) {
    return { ok: false, reason: 'duplicate' };
  }
  return { ok: true, url: parsed.href, name: parsed.hostname.replace(/^www\./, '') };
}

export function comparableUrl(url: string): string {
  return url
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/\/+$/, '');
}
