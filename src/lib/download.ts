export const downloadFile = (name: string, content: string, type: string) => download(name, new Blob([content], { type }));

function download(name: string, blob: Blob) {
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
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) {
      // Closing the sheet is an answer too; anything else falls back to a download.
      if ((e as Error).name === "AbortError") return;
    }
  }
  download(name, blob);
}
