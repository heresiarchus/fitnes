import { SystemBars, SystemBarsStyle } from "@capacitor/core";
import type { DayPhase } from "./components/Brand";
import type { Palette, Theme } from "./lib/types";
import { isNative } from "./native";
import { shellBars, shellLook } from "./shell";

const dark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

/** What index.html reads before anything is drawn, so a dark app doesn't open with a white flash. */
export const LOOK_KEY = "fitnes.look";

/** Set while the home screen's sky lies under the phone's clock and battery. */
let sky: DayPhase | null = null;

/** With an older web view the page ends below the clock, and the strip there keeps the app's background. */
const behindBars = () => document.documentElement.style.getPropertyValue("--safe-area-inset-top").trim() !== "0px";

/** The status bar's colour (browser) and its light or dark icons (phone) follow what is behind it. */
function paintBars() {
  const root = document.documentElement, dark = root.dataset.theme === "dark";
  const hero = sky && document.querySelector(".hero");
  const color = getComputedStyle(hero || root).getPropertyValue(hero ? "--k1" : "--bg").trim();
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  const lightIcons = dark || (!!hero && behindBars() && (sky === "evening" || sky === "night"));
  if (isNative) void SystemBars.setStyle({ style: lightIcons ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => { /* an older shell */ });
  shellBars();
}

/** The home screen is open: its sky is behind the bar. Returns what gives the bar back. */
export function skyBehindBars(phase: DayPhase) {
  sky = phase;
  paintBars();
  // Capacitor finds out only after the first picture whether the page may reach behind the bars.
  let later: ReturnType<typeof setTimeout>;
  const on = () => { clearTimeout(later); later = setTimeout(paintBars, 150); };
  if (isNative) window.addEventListener("resize", on);
  return () => { window.removeEventListener("resize", on); clearTimeout(later); sky = null; paintBars(); };
}

/** The colour behind the phone's status bar follows the app's background. */
function remember(theme: Theme, palette: Palette, resolved: string) {
  const root = document.documentElement;
  root.style.removeProperty("background");
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
  shellLook(theme, palette);
  paintBars();
  try { localStorage.setItem(LOOK_KEY, JSON.stringify({ t: theme, p: palette, r: resolved, b: bg })); } catch { /* private mode: only the flash comes back */ }
}

/**
 * Applies a theme and style at once. Transitions are paused for two frames so a switch is one
 * repaint instead of hundreds of colour animations at the same time (that was the stutter).
 * Called right on the tap, before the setting is saved, so the change is instant.
 */
export function applyLook(theme: Theme, palette: Palette) {
  const root = document.documentElement;
  const resolved = theme === "auto" ? (dark() ? "dark" : "light") : theme;
  if (root.dataset.theme !== resolved || root.dataset.palette !== palette) {
    root.classList.add("switching");
    root.dataset.theme = resolved;
    root.dataset.palette = palette;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("switching")));
  }
  remember(theme, palette, resolved);
}
