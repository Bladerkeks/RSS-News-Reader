/**
 * Lädt den gespeicherten Zustand und gibt ihn erst zurück, wenn er nicht schon überholt ist.
 * Ändert sich der Speicherstand während des Ladens (etwa durch einen Import direkt nach der
 * Dateiauswahl), würde das Ergebnis diese Änderung wieder verwerfen, also wird neu geladen.
 */
export async function loadCurrent<T>(
  getState: () => unknown,
  saved: () => Promise<void>,
  load: () => Promise<T>,
): Promise<T> {
  for (;;) {
    const before = getState();
    await saved();
    const fresh = await load();
    if (getState() === before) return fresh;
  }
}
