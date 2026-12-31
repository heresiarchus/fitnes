import { SystemBars, SystemBarsStyle, SystemBarType } from "@capacitor/core";
import { useEffect, useSyncExternalStore } from "react";
import { type DayPhase, dayPhase } from "./lib/date";
import type { Palette, Theme } from "./lib/types";
import { isNative } from "./native";
import { shellBars, shellLook } from "./shell";

const dark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

/** What index.html reads before anything is drawn, so a dark app doesn't open with a white flash. */
export const LOOK_KEY = "fitnes.look";

/** Set while a sky lies under the phone's clock and battery: on the home screen and over the day's record. */
let sky: DayPhase | null = null;

/** With an older web view the page ends below the clock, and the strip there keeps the app's background. */
const behindBars = () => document.documentElement.style.getPropertyValue("--safe-area-inset-top").trim() !== "0px";

/** The status bar's colour (browser) and the light or dark icons of both bars (phone) follow what is behind them. */
function paintBars() {
  const root = document.documentElement, dark = root.dataset.theme === "dark";
  const picture = sky && document.querySelector("main > .hero, main > .day-top:first-child > .atrail");
  const color = getComputedStyle(picture || root).getPropertyValue(picture ? "--k1" : "--bg").trim();
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  if (isNative) {
    const over = (bar: SystemBarType, night: boolean) => void SystemBars.setStyle({ bar, style: night ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => { /* an older shell */ });
    over(SystemBarType.StatusBar, dark || (!!picture && behindBars() && (sky === "evening" || sky === "night")));
    // At the bottom is the menu, dark at any time of day, unless a window covers it.
    over(SystemBarType.NavigationBar, dark || (behindBars() && !document.querySelector(".due-screen")));
  }
  shellBars();
}

/** A screen with a sky at the top is open. Returns what gives the bar back. */
export function skyBehindBars(phase: DayPhase) {
  sky = phase;
  paintBars();
  // Capacitor finds out only after the first picture whether the page may reach behind the bars.
  let later: ReturnType<typeof setTimeout>;
  const on = () => { clearTimeout(later); later = setTimeout(paintBars, 150); };
  if (isNative) window.addEventListener("resize", on);
  return () => { window.removeEventListener("resize", on); clearTimeout(later); sky = null; paintBars(); };
}

/** Stands in a window that covers the menu: the phone's buttons there change with it. */
export function SheetBars() {
  useEffect(() => { paintBars(); return paintBars; }, []);
  return null;
}

/** Kept for the next start: index.html and the phone's start screen open in the same colours. */
function remember(theme: Theme, palette: Palette, scene: DayPhase, resolved: string) {
  const root = document.documentElement;
  root.style.removeProperty("background");
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
  shellLook(theme, scene);
  paintBars();
  try { localStorage.setItem(LOOK_KEY, JSON.stringify({ t: theme, p: palette, r: resolved, b: bg })); } catch { /* private mode: only the flash comes back */ }
}

const watching = new Set<() => void>();
const watch = (on: () => void) => { watching.add(on); return () => { watching.delete(on); }; };
/** The part of the day whose colours the app wears: the real one, or the one the person likes best. */
export const useScene = (): DayPhase => useSyncExternalStore(watch, () => (document.documentElement.dataset.scene as DayPhase | undefined) ?? dayPhase());

/**
 * Applies a theme and the colours of a part of the day at once. Transitions are paused for two
 * frames so a switch is one repaint instead of hundreds of colour animations at the same time
 * (that was the stutter). Called right on the tap, before the setting is saved, so the change is
 * instant, and again when the morning turns into the day.
 */
export function applyLook(theme: Theme, palette: Palette) {
  const root = document.documentElement;
  const resolved = theme === "auto" ? (dark() ? "dark" : "light") : theme, scene = palette === "auto" ? dayPhase() : palette;
  const turned = root.dataset.scene !== scene;
  if (turned || root.dataset.theme !== resolved) {
    root.classList.add("switching");
    root.dataset.theme = resolved;
    root.dataset.scene = scene;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("switching")));
  }
  remember(theme, palette, scene, resolved);
  if (turned) for (const on of watching) on();
}
