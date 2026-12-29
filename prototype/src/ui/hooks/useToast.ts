import { useCallback, useEffect, useState } from 'react';

const VISIBLE_MS = 6000;

export interface Toast {
  text: string;
  canUndo: boolean;
}

export function useToast() {
  const [toast, setToast] = useState<Toast | null>(null);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const show = useCallback((text: string, canUndo = false) => setToast({ text, canUndo }), []);
  const hide = useCallback(() => setToast(null), []);
  return { toast, show, hide };
}
