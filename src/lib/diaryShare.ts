import type { DiaryItem, Item } from "./types";

/**
 * Diary entries now go to Claude unless switched off. Entries written before that are switched
 * on once: the changed entry is 1 ms newer than it was, so it reaches the other devices, while
 * any choice made by hand later (on any device) is newer still and wins.
 */
export function shareAllDiary(items: Item[]): DiaryItem[] {
  return items
    .filter((i): i is DiaryItem => i.kind === "diary" && !i.deleted && !i.share)
    .map((i) => {
      const t = Date.parse(i.updatedAt);
      return { ...i, share: true, updatedAt: new Date((Number.isFinite(t) ? t : Date.now()) + 1).toISOString() };
    });
}
