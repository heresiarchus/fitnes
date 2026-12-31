import { type TouchEvent, useRef } from "react";

/** How far the finger goes sideways, in pixels, to turn the page. */
const FAR = 48;

/** A sideways flick over an element, as over a page of a book: to the left is the next one (1), to the right the one before (-1). */
export function useSwipe(turn: (by: 1 | -1) => void) {
  const from = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => { from.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    onTouchEnd: (e: TouchEvent) => {
      const a = from.current, b = e.changedTouches[0];
      from.current = null;
      if (!a) return;
      const dx = b.clientX - a.x, dy = b.clientY - a.y;
      if (Math.abs(dx) >= FAR && Math.abs(dx) > 2 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
    },
  };
}
