import { useRef } from 'react';
import type { PointerEvent, RefObject } from 'react';

const DIRECTION_LOCK_PX = 8;
const TRIGGER_RATIO = 0.32;
const FLING_PX_PER_MS = 0.6;
const FLING_MIN_PX = 40;
const EXIT_MS = 180;

export type SwipeDirection = 'left' | 'right';

interface Gesture {
  startX: number;
  startY: number;
  startedAt: number;
  dx: number;
  locked: boolean;
}

/**
 * Horizontales Wischen. Senkrechtes Scrollen bleibt beim Browser (touch-action: pan-y).
 * Die Position wird direkt am Element gesetzt, damit beim Ziehen nichts neu rendert.
 */
export function useSwipe(
  target: RefObject<HTMLElement | null>,
  allowed: readonly SwipeDirection[],
  onSwipe: (direction: SwipeDirection) => void,
) {
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);

  const move = (dx: number, animated: boolean) => {
    const element = target.current;
    if (!element) return;
    element.style.transition = animated ? `transform ${EXIT_MS}ms ease-out` : 'none';
    element.style.transform = dx === 0 ? '' : `translateX(${dx}px)`;
    const direction = dx === 0 ? '' : dx > 0 ? 'right' : 'left';
    if (element.parentElement) element.parentElement.dataset['swipe'] = direction;
  };

  const finish = (direction: SwipeDirection) => {
    const width = target.current?.offsetWidth ?? 400;
    move(direction === 'right' ? width * 1.1 : -width * 1.1, true);
    window.setTimeout(() => onSwipe(direction), EXIT_MS);
  };

  const end = (cancelled: boolean) => {
    const current = gesture.current;
    gesture.current = null;
    if (!current?.locked) return;
    const width = target.current?.offsetWidth ?? 400;
    const distance = Math.abs(current.dx);
    const speed = distance / Math.max(1, performance.now() - current.startedAt);
    const far = distance > width * TRIGGER_RATIO;
    const fling = speed > FLING_PX_PER_MS && distance > FLING_MIN_PX;
    if (!cancelled && (far || fling)) finish(current.dx > 0 ? 'right' : 'left');
    else move(0, true);
  };

  return {
    swipe: finish,
    handlers: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.button !== 0) return;
        suppressClick.current = false;
        gesture.current = {
          startX: event.clientX,
          startY: event.clientY,
          startedAt: performance.now(),
          dx: 0,
          locked: false,
        };
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const current = gesture.current;
        if (!current) return;
        const dx = event.clientX - current.startX;
        const dy = event.clientY - current.startY;
        if (!current.locked) {
          if (Math.abs(dx) < DIRECTION_LOCK_PX) return;
          if (Math.abs(dx) < Math.abs(dy)) {
            gesture.current = null;
            return;
          }
          current.locked = true;
          suppressClick.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        const isAllowed = allowed.includes(dx > 0 ? 'right' : 'left');
        current.dx = isAllowed ? dx : 0;
        move(current.dx, false);
      },
      onPointerUp: () => end(false),
      onPointerCancel: () => end(true),
      onClickCapture(event: { preventDefault(): void; stopPropagation(): void }) {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
