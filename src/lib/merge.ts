import type { DayEntry, Stamps } from "./types";

/*
 * A day is written by several hands: the person on the phone, the person on the computer, and the
 * watch. Every answer therefore carries the time it was last changed (`stamps`), so that two copies
 * of a day are put together answer by answer instead of the later copy replacing the earlier one.
 */

/** Answers that only make sense together and change as one. */
const TOGETHER: Record<string, (keyof DayEntry)[]> = {
  weight: ["weight", "weightCond", "weightTime", "weightOrigin", "noWeight"],
  flags: ["flags", "ok"],
};
const GROUP_OF = new Map(Object.entries(TOGETHER).flatMap(([g, keys]) => keys.map((k) => [k as string, g])));
/** Fields made of parts that are answered separately: each reading of pressure, each painful place. */
const PARTS = new Set(["bp", "pain"]);
const NOT_ANSWERS = new Set(["date", "updatedAt", "deleted", "stamps"]);

type Flat = Map<string, unknown>;

/** The day's answers one by one: "feel", "bp.e1", "habitLog.move_before_pc"… */
export function flat(d: DayEntry | undefined): Flat {
  const out: Flat = new Map();
  if (!d || d.deleted) return out;
  for (const [k, v] of Object.entries(d)) {
    if (v === undefined || NOT_ANSWERS.has(k)) continue;
    const group = GROUP_OF.get(k);
    if (group) out.set(group, { ...(out.get(group) as object | undefined), [k]: v });
    else if (PARTS.has(k)) for (const [p, x] of Object.entries(v as object)) { if (x !== undefined) out.set(`${k}.${p}`, x); }
    else if (k === "habitLog") for (const m of v as NonNullable<DayEntry["habitLog"]>) out.set(`habitLog.${m.habitId}`, m);
    else out.set(k, v);
  }
  return out;
}

function unflat(date: string, answers: Flat): DayEntry {
  const out: Record<string, unknown> = { date };
  for (const [k, v] of answers) {
    const dot = k.indexOf("."), field = dot < 0 ? k : k.slice(0, dot);
    if (dot < 0) { if (field in TOGETHER) Object.assign(out, v); else out[field] = v; }
    else if (field === "habitLog") (out[field] ??= [] as unknown[]) && (out[field] as unknown[]).push(v);
    else out[field] = { ...(out[field] as object | undefined), [k.slice(dot + 1)]: v };
  }
  return out as unknown as DayEntry;
}

/** The same value, whatever order its parts were written in. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_, x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x)) ?? "";
}
export const same = (a: unknown, b: unknown) => a === b || canon(a) === canon(b);

/** Both days hold the same answers. */
export function sameDay(a: DayEntry | undefined, b: DayEntry | undefined): boolean {
  if (!!a?.deleted !== !!b?.deleted) return false;
  const x = flat(a), y = flat(b);
  return x.size === y.size && [...x].every(([k, v]) => y.has(k) && same(v, y.get(k)));
}

/** The answers that differ between two days: their new value, or undefined when it was taken away. */
export function changes(from: DayEntry | undefined, to: DayEntry | undefined): Flat {
  const a = flat(from), b = flat(to), out: Flat = new Map();
  for (const k of new Set([...a.keys(), ...b.keys()])) if (!same(a.get(k), b.get(k))) out.set(k, b.get(k));
  return out;
}

/** The day with these answers changed and everything else left alone; null when nothing is left in it. */
export function withChanges(d: DayEntry, patch: Flat): DayEntry | null {
  const all = flat(d);
  for (const [k, v] of patch) if (v === undefined) all.delete(k); else all.set(k, v);
  // Readings used to be single; once the list is written, the old single one is part of it.
  if (patch.has("temps")) { all.delete("temp"); all.delete("tempTime"); }
  if (patch.has("sickBps")) all.delete("sickBp");
  return all.size ? { ...unflat(d.date, all), updatedAt: d.updatedAt, ...(d.stamps ? { stamps: d.stamps } : {}) } : null;
}

/** The stamps of a record, unless a version of the app that didn't know them wrote it last. */
const stampsOf = (d: DayEntry | undefined): Stamps | undefined => (d?.stamps?.v === d?.updatedAt ? d?.stamps : undefined);

/** When this answer was last changed (or taken away) in this copy; "" when the copy can't tell. */
function changedAt(d: DayEntry | undefined, has: boolean, key: string): string {
  if (!d) return "";
  const s = stampsOf(d);
  return s?.f[key] ?? s?.all ?? (has ? d.updatedAt : "");
}

/** `next` as the new version of `prev`, with the time noted for every answer that differs. */
export function stamped(prev: DayEntry | undefined, next: DayEntry, now = next.updatedAt): DayEntry {
  const { stamps: _, ...rest } = next;
  const out: DayEntry = { ...rest, updatedAt: now };
  if (out.deleted) return out;
  const was = flat(prev), is = flat(next);
  const f: Record<string, string> = {};
  for (const k of new Set([...was.keys(), ...is.keys(), ...Object.keys(stampsOf(prev)?.f ?? {})])) {
    const at = same(was.get(k), is.get(k)) ? changedAt(prev, was.has(k), k) : now;
    if (at) f[k] = at;
  }
  // After a deletion everything not written since is known to be gone.
  const all = prev?.deleted ? prev.updatedAt : stampsOf(prev)?.all;
  out.stamps = { v: now, f, ...(all ? { all } : {}) };
  return out;
}

/** A moment right after both: the joined day is newer than either copy, and the same on every device. */
function after(a: string, b: string): string {
  const last = a > b ? a : b, t = Date.parse(last);
  return Number.isNaN(t) ? last + "+" : new Date(t + 1).toISOString();
}

/**
 * Two copies of one day put together: of each answer the one changed later. Returns `a` or `b`
 * itself when it already holds everything.
 */
export function mergeDays(a: DayEntry, b: DayEntry): DayEntry {
  const later = a.updatedAt >= b.updatedAt ? a : b;
  // A day deleted as a whole is gone, unless it was written again later.
  if (a.deleted || b.deleted || sameDay(a, b)) return later;
  const x = flat(a), y = flat(b), all: Flat = new Map(), f: Record<string, string> = {};
  for (const k of new Set([...x.keys(), ...y.keys(), ...Object.keys(stampsOf(a)?.f ?? {}), ...Object.keys(stampsOf(b)?.f ?? {})])) {
    const ta = changedAt(a, x.has(k), k), tb = changedAt(b, y.has(k), k);
    const mine = ta === tb ? (x.has(k) === y.has(k) ? later === a : x.has(k)) : ta > tb;
    const v = (mine ? x : y).get(k);
    if (v !== undefined) all.set(k, v);
    const at = ta > tb ? ta : tb;
    if (at) f[k] = at;
  }
  // "Not ill any more" takes the illness's details along, whoever wrote them; the same for pain.
  if (all.get("ill") === false) for (const k of ["temps", "sickBps", "symptoms", "symptomsOther", "temp", "tempTime", "sickBp"]) all.delete(k);
  if (all.get("painOn") === false) for (const k of [...all.keys()]) if (/^(pain\.|nightEpisode$|episodeNote$)/.test(k) || (k === "flags" && !(all.get(k) as { ok?: true }).ok)) all.delete(k);
  const out = unflat(a.date, all);
  if (sameDay(out, later)) return later;
  const other = later === a ? b : a;
  if (sameDay(out, other)) return other;
  const at = after(a.updatedAt, b.updatedAt), floor = [stampsOf(a)?.all, stampsOf(b)?.all].filter(Boolean).sort().pop();
  return { ...out, updatedAt: at, stamps: { v: at, f, ...(floor ? { all: floor } : {}) } };
}
