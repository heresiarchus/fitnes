import { tell } from "../components/Ask";
import { isNative } from "../native";
import { hasShell, shellPrint, shellSave } from "../shell";

/** Saves a text as a file. In the Android app the phone asks where to put it. */
export const downloadFile = (name: string, content: string, type: string) => download(name, new Blob([content], { type }));

async function download(name: string, blob: Blob): Promise<void> {
  if (isNative) {
    // Android's web view drops a page's downloads without a word: the shell saves them, an old shell can't.
    if (!hasShell()) return tell("old");
    try { await shellSave(name, blob); } catch { tell("save"); }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A picture: through the phone's share sheet where there is one, otherwise as a download. */
export async function saveBlob(name: string, blob: Blob): Promise<void> {
  const file = new File([blob], name, { type: blob.type });
  if (!isNative && matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) {
      // Closing the sheet is an answer too; anything else falls back to a download.
      if ((e as Error).name === "AbortError") return;
    }
  }
  await download(name, blob);
}

/** Prints the page (or saves it as PDF). */
export function printPage(name: string): void {
  if (!isNative) { window.print(); return; }
  if (!hasShell()) { tell("old"); return; }
  void shellPrint(name).catch(() => tell("print"));
}
