import type { Palette, Theme } from "./lib/types";

const dark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;

/** What index.html reads before anything is drawn, so a dark app doesn't open with a white flash. */
export const LOOK_KEY = "fitnes.look";

/** The colour behind the phone's status bar follows the app's background. */
function remember(theme: Theme, palette: Palette, resolved: string) {
  const root = document.documentElement;
  root.style.removeProperty("background");
  const bg = getComputedStyle(root).getPropertyValue("--bg").trim();
  if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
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
