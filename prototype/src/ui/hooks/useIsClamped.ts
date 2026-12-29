import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

/** Meldet, ob ein auf wenige Zeilen gekürzter Text mehr enthält, als zu sehen ist. */
export function useIsClamped(target: RefObject<HTMLElement | null>, text: string): boolean {
  const [isClamped, setIsClamped] = useState(false);
  useLayoutEffect(() => {
    const element = target.current;
    if (!element) return undefined;
    const update = () => setIsClamped(element.scrollHeight > element.clientHeight + 1);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [target, text]);
  return isClamped;
}
