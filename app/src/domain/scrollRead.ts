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
