/**
 * Zeilen, die beim Scrollen nach unten oben aus dem Bild verschwunden sind: alle von der bisher
 * obersten sichtbaren bis vor die jetzt oberste. So geht auch bei schnellem Wischen nichts verloren.
 * Beim Zurückscrollen oder wenn die alte Zeile nicht mehr in der Liste steht, ist es keine.
 */
export function scrolledPast(
  keys: readonly string[],
  previousTop: string,
  currentTop: string,
): string[] {
  const from = keys.indexOf(previousTop);
  const to = keys.indexOf(currentTop);
  return from >= 0 && to > from ? keys.slice(from, to) : [];
}

/** So lange nach dem Loslassen zählt der Nachlauf eines Wischers noch als selbst gescrollt. */
export const FLING_MS = 4000;

/**
 * Ob die Liste gerade der Hand folgt. Bewegt sie sich lange nach dem letzten Loslassen noch,
 * hat das niemand gelesen. releasedAt ist null, solange der Finger zieht.
 */
export function followsFinger(releasedAt: number | null, now: number): boolean {
  return releasedAt === null || now - releasedAt <= FLING_MS;
}
