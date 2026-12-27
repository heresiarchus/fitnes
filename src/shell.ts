import { Capacitor, registerPlugin } from "@capacitor/core";
import type { Palette, Theme } from "./lib/types";

/** ShellPlugin.java: what a page can't do by itself inside the Android app. */
interface ShellPlugin {
  start(): Promise<{ splash: boolean }>;
  ready(): Promise<void>;
  seen(): Promise<void>;
  look(o: { theme: Theme; palette: Palette }): Promise<void>;
  bars(): Promise<void>;
  saveFile(o: { name: string; mime: string; data: string }): Promise<{ saved: boolean }>;
  print(o: { name: string }): Promise<void>;
}
const Shell = registerPlugin<ShellPlugin>("FitnesShell");

/** The installed Android app has the parts added with the new widgets; older ones and browsers don't. */
export const hasShell = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("FitnesShell");

/** Whether the start screen is still over the page. */
export const splashOn = () => Shell.start().then((r) => r.splash, () => false);
/** The page is drawn; resolves when the start screen has gone. */
export const pageDrawn = () => Shell.ready().catch(() => {});
/** The page's first picture is on the screen: under a start screen that happens only after pageDrawn. */
export function tellFirstPicture() {
  try {
    const eye = new PerformanceObserver((list) => {
      if (!list.getEntriesByName("first-contentful-paint").length) return;
      eye.disconnect();
      void Shell.seen().catch(() => {});
    });
    eye.observe({ type: "paint", buffered: true });
  } catch { /* the phone waits a little by itself */ }
}
/** The next start opens in these colours. */
export const shellLook = (theme: Theme, palette: Palette) => { if (hasShell()) void Shell.look({ theme, palette }).catch(() => {}); };
/** After Capacitor has set the bars' icons: the app's own colour behind them. */
export const shellBars = () => { if (hasShell()) void Shell.bars().catch(() => {}); };
export const shellPrint = (name: string) => Shell.print({ name });

let saving: Promise<boolean> | undefined;
/** The phone's "save as" window; false when it was closed without saving. A second tap while it opens changes nothing. */
export const shellSave = (name: string, blob: Blob) => (saving ??= save(name, blob).finally(() => { saving = undefined; }));

async function save(name: string, blob: Blob): Promise<boolean> {
  const url = await new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error ?? new Error("not read"));
    r.readAsDataURL(blob);
  });
  return (await Shell.saveFile({ name, mime: blob.type.split(";")[0] || "application/octet-stream", data: url.slice(url.indexOf(",") + 1) })).saved;
}
