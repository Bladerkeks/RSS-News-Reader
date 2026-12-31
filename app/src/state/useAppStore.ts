import { useCallback, useEffect, useRef, useState } from 'react';
import type { Repository } from '../db/repository';
import { appReducer } from './appState';
import type { AppAction, AppState } from './appState';
import { loadCurrent } from './loadCurrent';

/**
 * Hält den Zustand im Speicher und schreibt jede Änderung der Reihe nach in die Datenbank.
 * Die Oberfläche arbeitet synchron weiter; ein Fehler beim Speichern stoppt sie nicht.
 */
export function useAppStore(repository: Repository | null, onSaveError: () => void) {
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const current = useRef<AppState | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const replace = useCallback((next: AppState) => {
    current.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    if (!repository) return;
    let isActive = true;
    repository.load().then(
      (loaded) => {
        if (isActive) replace(loaded);
      },
      (error: unknown) => {
        if (isActive) setLoadError(error instanceof Error ? error.message : 'Unbekannter Fehler');
      },
    );
    return () => {
      isActive = false;
    };
  }, [repository, replace]);

  const dispatch = useCallback(
    (action: AppAction) => {
      const previous = current.current;
      if (!previous || !repository) return;
      const next = appReducer(previous, action);
      replace(next);
      queue.current = queue.current
        .then(() => repository.save(previous, next))
        .catch((error: unknown) => {
          console.warn('Speichern fehlgeschlagen', error);
          onSaveError();
        });
    },
    [repository, replace, onSaveError],
  );

  /** Lädt den Zustand neu, etwa wenn die Hintergrundaufgabe inzwischen Neues geholt hat. */
  const reload = useCallback(async () => {
    if (!repository) return;
    const fresh = await loadCurrent(
      () => current.current,
      () => queue.current,
      () => repository.load(),
    );
    replace({ ...fresh, undo: current.current?.undo ?? null });
  }, [repository, replace]);

  const getState = useCallback(() => current.current, []);
  return { state, loadError, dispatch, reload, getState };
}
