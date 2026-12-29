import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';
import { layoutForWidth } from '../layout.ts';
import type { Layout } from '../layout.ts';

/** Richtet sich nach der Breite der App, nicht des Fensters (Drehen, geteilter Bildschirm). */
export function useLayout(target: RefObject<HTMLElement | null>): Layout {
  const [layout, setLayout] = useState<Layout>('compact');
  useLayoutEffect(() => {
    const element = target.current;
    if (!element) return undefined;
    const update = () => setLayout(layoutForWidth(element.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return layout;
}
