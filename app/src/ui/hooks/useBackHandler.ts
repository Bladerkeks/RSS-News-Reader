import { useEffect } from 'react';
import { BackHandler } from 'react-native';

/** Fängt die Zurück-Taste ab, solange `isActive` gilt; der zuletzt angemeldete Handler kommt zuerst. */
export function useBackHandler(isActive: boolean, onBack: () => void) {
  useEffect(() => {
    if (!isActive) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [isActive, onBack]);
}
