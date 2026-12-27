import { useEffect, useRef, useState } from "react";
import { getHealthState, useHealthState } from "../db";
import { pullHealth, QUOTA } from "../health";
import { useI18n } from "../i18n";
import { iso } from "../lib/date";
import { isNative } from "../native";

export interface Refresh { state: "idle" | "busy" | "done" | "err"; label: string; run: () => void }

/** Fetching fresh data from Samsung Health (through Health Connect) on request; null where there is none. */
export function useRefresh(): Refresh | null {
  const { t, lang } = useI18n();
  const st = useHealthState();
  const [state, setState] = useState<Refresh["state"]>("idle");
  if (!isNative || !st?.on) return null;
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const at = (x?: string) => {
    if (!x) return "—";
    const d = new Date(x);
    const time = d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
    return iso(d) === iso(new Date()) ? time : `${d.toLocaleDateString(loc, { day: "numeric", month: "short" })} ${time}`;
  };
  const label = st.lastError === QUOTA ? t("hf.quota") : t("hf.line", { data: at(st.lastDataAt), pulled: at(st.lastPullAt) });
  const run = async () => {
    if (state === "busy") return;
    setState("busy");
    let after: "done" | "err" = "err";
    try { await pullHealth(2); after = (await getHealthState())?.lastError ? "err" : "done"; } finally { setState(after); setTimeout(() => setState("idle"), after === "err" ? 3000 : 1600); }
  };
  return { state, label, run: () => void run().catch(() => {}) };
}

/**
 * A small round button in the corner of the home screen. It spins while working and shows a tick
 * when done; how fresh the data is sits in its label for screen readers and a long press.
 */
export function HealthRefresh({ r }: { r: Refresh }) {
  const { t } = useI18n();
  return (
    <button type="button" className={"hrefresh " + r.state} aria-label={`${t("hf.refresh")} · ${r.label}`} title={r.label} onClick={r.run}>
      {r.state === "err"
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v8M12 18h.01" /></svg>
        : r.state === "done"
        ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" /></svg>}
    </button>
  );
}

/** How far the finger goes for a full ring. */
const FULL = 110;
/** Controls that are dragged themselves, and whatever lies over the page. */
const OWN = "input, textarea, select, .wheel, .due-screen, .tabbar";

/**
 * Pulling the page down from its very top, as a share of the way: at 1 letting go runs `go`.
 * `null` when nothing is being pulled. Scrolling and sideways moves are left alone.
 */
export function usePull(on: boolean, go: () => void): number | null {
  const [p, setP] = useState<number | null>(null);
  const run = useRef(go);
  run.current = go;
  useEffect(() => {
    if (!on) return;
    let from: { x: number; y: number } | null = null, at: number | null = null;
    const set = (v: number | null) => { at = v; setP(v); };
    const start = (e: TouchEvent) => {
      from = e.touches.length === 1 && window.scrollY <= 0 && !(e.target as Element).closest(OWN) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
      if (at != null) set(null);
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x, dy = e.touches[0].clientY - from.y;
      if (at == null && (dy < 0 || Math.abs(dx) > Math.max(8, dy))) { from = null; return; }
      if (at == null && dy < 10) return;
      if (e.cancelable) e.preventDefault();
      set(Math.max(0, Math.min(1, (dy - 10) / FULL)));
    };
    const end = () => { const full = at === 1; from = null; if (at != null) set(null); if (full) run.current(); };
    const cancel = () => { from = null; if (at != null) set(null); };
    const root = document.documentElement;
    root.classList.add("pulls");
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", cancel);
    return () => {
      root.classList.remove("pulls");
      window.removeEventListener("touchstart", start); window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end); window.removeEventListener("touchcancel", cancel);
    };
  }, [on]);
  return p;
}
