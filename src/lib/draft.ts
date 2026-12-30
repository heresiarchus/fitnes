/** A diary entry being written: kept on this device until it is added, so leaving the page loses nothing. */
export interface DiaryDraft { text: string; rating: number | null; share: boolean }

const PREFIX = "fitnes.diaryDraft.";
/** An unfinished text older than this is of no use to anyone. */
const KEEP_DAYS = 14;

export function getDraft(date: string): DiaryDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(PREFIX + date) ?? "null") as DiaryDraft | null;
    return d && typeof d.text === "string" && d.text.trim() ? { text: d.text, rating: typeof d.rating === "number" ? d.rating : null, share: d.share !== false } : null;
  } catch { return null; }
}

/** An empty text removes the draft. */
export function putDraft(date: string, d: DiaryDraft | null) {
  try {
    if (d?.text.trim()) localStorage.setItem(PREFIX + date, JSON.stringify(d)); else localStorage.removeItem(PREFIX + date);
    const old = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX) && k.slice(PREFIX.length) < old) localStorage.removeItem(k);
  } catch { /* private mode: only while the page is open */ }
}
