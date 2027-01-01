import type { DayEntry, Settings, Stamps } from "./types";

/*
 * A day is written by several hands: the person on the phone, the person on the computer, and the
 * watch. Every answer therefore carries the time it was last changed (`stamps`), so that two copies
 * of a day are put together answer by answer instead of the later copy replacing the earlier one.
 * The settings are joined the same way: a goal changed on the computer and a reminder changed on
 * the phone both stay.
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

/** A record written on several devices; its parts carry the time they were last changed. */
interface Stamped { updatedAt: string; deleted?: true; stamps?: Stamps }
interface Parts<T extends Stamped> {
  /** The record's parts one by one, without its own bookkeeping. */
  split(r: T | undefined): Flat;
  /** The record made of these parts; the bookkeeping is added after. */
  build(like: T, parts: Flat): T;
  /** What follows from the parts together, whoever wrote them. */
  tidy?(parts: Flat): void;
}

/** The stamps of a record, unless a version of the app that didn't know them wrote it last. */
const stampsOf = (r: Stamped | undefined): Stamps | undefined => (r?.stamps?.v === r?.updatedAt ? r?.stamps : undefined);

/** When this part was last changed (or taken away) in this copy; "" when the copy can't tell. */
function changedAt(r: Stamped | undefined, has: boolean, key: string): string {
  if (!r) return "";
  const s = stampsOf(r);
  return s?.f[key] ?? s?.all ?? (has ? r.updatedAt : "");
}

/** A moment right after both: the joined record is newer than either copy, and the same on every device. */
function after(a: string, b: string): string {
  const last = a > b ? a : b, t = Date.parse(last);
  return Number.isNaN(t) ? last + "+" : new Date(t + 1).toISOString();
}

const equal = (x: Flat, y: Flat) => x.size === y.size && [...x].every(([k, v]) => y.has(k) && same(v, y.get(k)));

function stampedBy<T extends Stamped>({ split }: Parts<T>, prev: T | undefined, next: T, time: string): T {
  const { stamps: _, ...rest } = next;
  // A clock set back (or two writes in one millisecond) must not make the newer version look old or already sent.
  const now = prev && prev.updatedAt >= time ? after(prev.updatedAt, time) : time;
  const out = { ...rest, updatedAt: now } as T;
  if (out.deleted) return out;
  const was = split(prev), is = split(next);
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

function mergeBy<T extends Stamped>({ split, build, tidy }: Parts<T>, a: T, b: T): T {
  const later = a.updatedAt >= b.updatedAt ? a : b;
  // A record deleted as a whole is gone, unless it was written again later.
  if (a.deleted || b.deleted) return later;
  const x = split(a), y = split(b), all: Flat = new Map(), f: Record<string, string> = {};
  if (equal(x, y)) return later;
  for (const k of new Set([...x.keys(), ...y.keys(), ...Object.keys(stampsOf(a)?.f ?? {}), ...Object.keys(stampsOf(b)?.f ?? {})])) {
    const ta = changedAt(a, x.has(k), k), tb = changedAt(b, y.has(k), k);
    const mine = ta === tb ? (x.has(k) === y.has(k) ? later === a : x.has(k)) : ta > tb;
    const v = (mine ? x : y).get(k);
    if (v !== undefined) all.set(k, v);
    const at = ta > tb ? ta : tb;
    if (at) f[k] = at;
  }
  tidy?.(all);
  if (equal(all, split(later))) return later;
  const other = later === a ? b : a;
  if (equal(all, split(other))) return other;
  const at = after(a.updatedAt, b.updatedAt), floor = [stampsOf(a)?.all, stampsOf(b)?.all].filter(Boolean).sort().pop();
  return { ...build(later, all), updatedAt: at, stamps: { v: at, f, ...(floor ? { all: floor } : {}) } };
}

const DAY: Parts<DayEntry> = {
  split: flat,
  build: (like, parts) => unflat(like.date, parts),
  tidy: (all) => {
    // "Not ill any more" takes the illness's details along, whoever wrote them; the same for pain.
    if (all.get("ill") === false) for (const k of ["temps", "sickBps", "symptoms", "symptomsOther", "temp", "tempTime", "sickBp"]) all.delete(k);
    if (all.get("painOn") === false) for (const k of [...all.keys()]) if (/^(pain\.|nightEpisode$|episodeNote$)/.test(k) || (k === "flags" && !(all.get(k) as { ok?: true }).ok)) all.delete(k);
  },
};
/** `next` as the new version of `prev`, with the time noted for every answer that differs. */
export const stamped = (prev: DayEntry | undefined, next: DayEntry, now = next.updatedAt): DayEntry => stampedBy(DAY, prev, next, now);
/**
 * Two copies of one day put together: of each answer the one changed later. Returns `a` or `b`
 * itself when it already holds everything.
 */
export const mergeDays = (a: DayEntry, b: DayEntry): DayEntry => mergeBy(DAY, a, b);

/** Settings that are lists or groups of things changed one at a time, and what each is known by. */
const LISTS = { habits: "id", goals: "metric", blocks: "id", modes: "id" } as const, GROUPS = new Set(["reminders", "sources", "layout", "view", "modeFrom", "modeDay", "lessSeen"]);
const SETTINGS: Parts<Settings> = {
  split: (s) => {
    const out: Flat = new Map();
    for (const [k, v] of Object.entries(s ?? {})) {
      if (v === undefined || k === "updatedAt" || k === "stamps") continue;
      if (k in LISTS) {
        const id = LISTS[k as keyof typeof LISTS], list = v as Record<string, unknown>[];
        for (const x of list) out.set(`${k}.${x[id]}`, x);
        out.set(`${k}#`, list.map((x) => x[id]));
      } else if (GROUPS.has(k)) for (const [p, x] of Object.entries(v as object)) out.set(`${k}.${p}`, x);
      else out.set(k, v);
    }
    return out;
  },
  build: (_, parts) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of parts) {
      const [, field, part] = /^(\w+)([.#].*)?$/s.exec(k) ?? [k, k, undefined];
      if (!part) out[field] = v;
      else if (field in LISTS) (out[field] ??= [] as unknown[]) && part !== "#" && (out[field] as unknown[]).push(v);
      else out[field] = { ...(out[field] as object | undefined), [part.slice(1)]: v };
    }
    // In the order set last; what the other device added meanwhile comes at the end.
    for (const [k, id] of Object.entries(LISTS)) {
      const order = (parts.get(`${k}#`) ?? []) as unknown[], at = (x: unknown) => { const i = order.indexOf((x as Record<string, unknown>)[id]); return i < 0 ? order.length : i; };
      if (out[k]) out[k] = [...(out[k] as unknown[])].sort((a, b) => at(a) - at(b));
    }
    return out as unknown as Settings;
  },
};
/** The settings after a change, with the time noted for everything that differs. */
export const stampedSettings = (prev: Settings, next: Settings, now: string): Settings => stampedBy(SETTINGS, prev, next, now);
/** Two copies of the settings put together, of each thing the one changed later. */
export const mergeSettings = (a: Settings, b: Settings): Settings => mergeBy(SETTINGS, a, b);
