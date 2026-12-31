import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type DayPhase, dayPhase, iso } from "./lib/date";

/**
 * The app stays open for days on the phone, so nothing may assume that the day it was drawn on
 * is still today. The clock looks every half a minute and whenever the app returns to the screen.
 */
const TICK_MS = 30 * 1000;

function subscribe(onTick: () => void) {
  const id = setInterval(onTick, TICK_MS);
  document.addEventListener("visibilitychange", onTick);
  window.addEventListener("focus", onTick);
  return () => { clearInterval(id); document.removeEventListener("visibilitychange", onTick); window.removeEventListener("focus", onTick); };
}

/** Today's date (YYYY-MM-DD); components redraw when midnight passes. */
export const useToday = (): string => useSyncExternalStore(subscribe, () => iso(new Date()));
/** Morning, day, evening or night, changing while the app is open. */
export const useDayPhase = (): DayPhase => useSyncExternalStore(subscribe, () => dayPhase());
/** Minutes from midnight, to the nearest five: a clock hand has no use for more. */
export const useMinutes = (): number => useSyncExternalStore(subscribe, () => { const d = new Date(); return Math.floor((d.getHours() * 60 + d.getMinutes()) / 5) * 5; });
/** The current hour, for what depends on the time of day. */
export const useHour = (): number => useSyncExternalStore(subscribe, () => new Date().getHours());

/**
 * True for a while after the screen is opened (or returned to), then false: decorative motion
 * runs only then, so a phone left on the page draws nothing.
 */
export function useAwake(ms = 10 * 1000): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    let id = setTimeout(() => setOn(false), ms);
    const back = () => {
      clearTimeout(id);
      const seen = document.visibilityState === "visible";
      setOn(seen);
      if (seen) id = setTimeout(() => setOn(false), ms);
    };
    document.addEventListener("visibilitychange", back);
    return () => { clearTimeout(id); document.removeEventListener("visibilitychange", back); };
  }, [ms]);
  return on;
}

/** Away from the screen this long means the person comes back to a new visit, not to the same one. */
const NEW_VISIT_MS = 30 * 60 * 1000;

/** Runs `go` when the person comes back to the open app after a while. */
export function useNewVisit(go: () => void) {
  const run = useRef(go);
  run.current = go;
  useEffect(() => {
    let hiddenAt: number | null = null;
    const on = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
      if (hiddenAt != null && Date.now() - hiddenAt >= NEW_VISIT_MS) run.current();
      hiddenAt = null;
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
}

/**
 * The day a form was opened on. Midnight doesn't change it under someone who is still writing;
 * coming back after a while does. `follow` moves to today at once.
 */
export function useOpenedDay(): { day: string; follow: () => void } {
  const [day, setDay] = useState(() => iso(new Date()));
  const follow = () => setDay(iso(new Date()));
  useNewVisit(follow);
  return { day, follow };
}
