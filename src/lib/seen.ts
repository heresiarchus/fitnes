/**
 * What a screen showed last, so a number or the person on the path goes on from there. Within
 * the session it is kept for any key; what must survive closing the app is kept for one day.
 */
const KEY = "fitnes.seen";
const mem = new Map<string, number>();

function read(): Record<string, number> {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; }
}

export function lastSeen(key: string): number | undefined {
  if (mem.has(key)) return mem.get(key);
  const v = read()[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

/** `day`: also remember it after the app is closed, until something of another day is remembered. */
export function setSeen(key: string, v: number, day?: string) {
  mem.set(key, v);
  if (!day) return;
  const kept = Object.fromEntries(Object.entries(read()).filter(([k]) => k.includes(day)));
  try { localStorage.setItem(KEY, JSON.stringify({ ...kept, [key]: v })); } catch { /* private mode: starts over next time */ }
}
