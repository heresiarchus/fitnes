import { type RefObject, useEffect, useState } from "react";
import { cheered, takeCheer } from "../lib/cheer";

/** A short double buzz. Browsers allow it only after a tap on the page; then it is simply silent. */
export const buzz = () => { try { navigator.vibrate?.([35, 60, 45]); } catch { /* not allowed here */ } };

/** Really on the screen: scrolled to, and not under a window. */
function seen(el: HTMLElement): boolean {
  if (document.visibilityState !== "visible") return false;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (r.top < 0 || r.bottom > window.innerHeight) return false;
  const top = document.elementFromPoint(x, y);
  return !!top && (el === top || el.contains(top) || top.contains(el));
}

/**
 * True for a moment when the goal `id` is reached: once a day, and only when the place where it
 * is celebrated can be seen. A goal reached while the phone was in the pocket waits for that.
 */
export function useCheer(box: RefObject<HTMLElement | null>, id: string, done: boolean, date: string): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!done || cheered(id, date)) return;
    let off = 0;
    const look = setInterval(() => {
      if (!box.current || !seen(box.current)) return;
      clearInterval(look);
      if (!takeCheer(id, date)) return;
      buzz();
      setOn(true);
      off = window.setTimeout(() => setOn(false), 1400);
    }, 700);
    return () => { clearInterval(look); clearTimeout(off); setOn(false); };
  }, [box, id, done, date]);
  return on;
}

/** Short strokes flying out of the middle of the element they are put in. */
export function Burst() {
  return <svg className="burst" viewBox="-60 -60 120 120" aria-hidden="true"><g className="burst-g">{Array.from({ length: 12 }, (_, i) => <line key={i} transform={`rotate(${i * 30})`} y1="-34" y2="-54" pathLength="1" />)}</g></svg>;
}
