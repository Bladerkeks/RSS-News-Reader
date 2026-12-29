import { useEffect, useReducer } from 'react';
import { createSampleState, withCurrentSampleTexts } from '../../data/sampleData.ts';
import { suggestions } from '../../data/suggestedSources.ts';
import { appReducer } from '../../state/appState.ts';
import type { AppState } from '../../state/appState.ts';
import { loadState, saveState } from '../../state/storage.ts';

export function createInitialState(): AppState {
  return appReducer(createSampleState(Date.now()), { type: 'suggestionsAdded', ...suggestions });
}

function restoreState(): AppState {
  const saved = loadState(() => localStorage);
  if (!saved) return createInitialState();
  const current = withCurrentSampleTexts(saved);
  return current.hasSuggestions
    ? current
    : appReducer(current, { type: 'suggestionsAdded', ...suggestions });
}

export function useAppStore() {
  const [state, dispatch] = useReducer(appReducer, null, restoreState);
  useEffect(() => {
    saveState(state, () => localStorage);
  }, [state]);
  return { state, dispatch };
}
