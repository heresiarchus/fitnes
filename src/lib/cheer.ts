const KEY = "fitnes.cheered";

const read = (date: string): string[] => {
  const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as { date?: string; ids?: string[] } | null;
  return v?.date === date && Array.isArray(v.ids) ? v.ids : [];
};

/** Whether that goal has had its celebration that day (or can't have one: nothing is remembered here). */
export function cheered(id: string, date: string): boolean {
  try { return read(date).includes(id); } catch { return true; }
}

/** True the first time a goal is reached that day on this device, false from then on. */
export function takeCheer(id: string, date: string): boolean {
  try {
    const ids = read(date);
    if (ids.includes(id)) return false;
    localStorage.setItem(KEY, JSON.stringify({ date, ids: [...ids, id] }));
    return true;
  } catch { return false; }
}

const MARK = "fitnes.weightMark";
/**
 * The weight mark (3, 5, 10 %) that was passed since the last look, or 0. The first look only
 * remembers: marks passed long ago are not news. A new starting weight starts over the same way.
 */
export function takeMark(start: number, reached: number): number {
  try {
    const v = JSON.parse(localStorage.getItem(MARK) ?? "null") as { start?: number; pct?: number } | null;
    const known = v?.start === start && typeof v.pct === "number" ? v.pct : null;
    if (known == null || reached > known) localStorage.setItem(MARK, JSON.stringify({ start, pct: reached }));
    return known != null && reached > known ? reached : 0;
  } catch { return 0; }
}
