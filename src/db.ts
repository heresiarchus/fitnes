import Dexie, { type EntityTable } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { shareAllDiary } from "./lib/diaryShare";
import { flat, mergeSettings, sameDay, stamped, stampedSettings } from "./lib/merge";
import { DEFAULT_SETTINGS, EPOCH, normalizeSettings } from "./lib/settings";
import type { DayEntry, DaysMap, Item, Settings, SheetsConfig, SyncConfig } from "./lib/types";
import { connectionRecords, type Secret, stampLegacy } from "./cloud/plan";

interface SettingsRow extends Settings { key: "main" }
type MetaRow = { key: "sync"; value: SyncConfig } | { key: "sheets"; value: SheetsConfig } | { key: "health"; value: HealthState } | { key: "migrations"; value: string[] } | { key: "cloud"; value: CloudState } | { key: "oldCopy"; value: OldCopyResult };
/** When the last of the old GitHub copy moved to the account, and how many records only it had. */
export interface OldCopyResult { at: string; added: number }
export interface CloudState { userId: string; lastServerAt: string | null; synced: Record<string, string>; lastAt?: string; /** 2 = pulled in full once since pulls overlap, so nothing missed before stays missed. */ v?: 2 }
export interface HealthState { on: boolean; history?: boolean; lastPullAt?: string; /** When Health Connect last really gave something: how fresh the numbers are. */ lastReadAt?: string; lastFullAt?: string; /** The last look a week back. */ lastRecentAt?: string; lastError?: string; lastCount?: number; /** End of Samsung's latest step record today: how fresh its data in Health Connect is. */ lastDataAt?: string; /** Health Connect refused for quota: automatic pulls wait until then. */ pausedUntil?: string; /** Roughly how many Health Connect calls the last pull made. */ lastCalls?: number; /** Workouts this phone has read before (date|start|type), to notice when one is deleted on the watch. */ seen?: string[] }

export const db = new Dexie("fitnes") as Dexie & {
  days: EntityTable<DayEntry, "date">;
  settings: EntityTable<SettingsRow, "key">;
  meta: EntityTable<MetaRow, "key">;
  items: EntityTable<Item, "id">;
};

db.version(1).stores({ days: "date", settings: "key" });
db.version(2).stores({ days: "date", settings: "key", meta: "key" });
db.version(3).stores({ days: "date", settings: "key", meta: "key", items: "id, kind" });

export { DEFAULT_SETTINGS, EPOCH, normalizeSettings };

/** Fired after every user-made local change, so sync can push it. */
export const localChanges = new EventTarget();
const changed = () => localChanges.dispatchEvent(new Event("change"));

/** Settings, and whether they have been read yet: until then these are only the defaults. */
export function useStoredSettings(): { settings: Settings; ready: boolean } {
  const row = useLiveQuery(async () => (await db.settings.get("main")) ?? null, []);
  const settings = useMemo(() => {
    const { key: _key, ...rest } = row ?? ({} as Partial<SettingsRow>);
    return normalizeSettings(rest);
  }, [row]);
  return { settings, ready: row !== undefined };
}
export const useSettings = (): Settings => useStoredSettings().settings;

export async function getSettings(): Promise<Settings> {
  const row = await db.settings.get("main");
  const { key: _key, ...rest } = row ?? ({} as Partial<SettingsRow>);
  return normalizeSettings(rest);
}

/** A change worked out from the settings as they are stored now takes a function: two quick taps then both count. */
export async function updateSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)) {
  await db.transaction("rw", db.settings, async () => {
    const { key: _key, ...cur } = (await db.settings.get("main")) ?? ({} as Partial<SettingsRow>);
    const was = normalizeSettings(cur);
    await db.settings.put({ ...stampedSettings(was, { ...was, ...(typeof patch === "function" ? patch(was) : patch) }, new Date().toISOString()), key: "main" });
  });
  changed();
}

/** Writes settings that came from sync (keeps their timestamp, no change event); what was changed here meanwhile stays. */
export async function putSyncedSettings(s: Settings) {
  await db.transaction("rw", db.settings, async () => {
    const { key: _key, ...cur } = (await db.settings.get("main")) ?? ({} as Partial<SettingsRow>);
    const mine = cur.updatedAt ? normalizeSettings(cur) : null, next = mine ? mergeSettings(mine, normalizeSettings(s)) : normalizeSettings(s);
    if (next !== mine) await db.settings.put({ ...next, key: "main" });
  });
}

/** All live (not deleted) days as a date-keyed map; undefined while loading. */
export function useDays(): DaysMap | undefined {
  return useLiveQuery(async () => {
    const map: DaysMap = {};
    await db.days.each((d) => { if (!d.deleted) map[d.date] = d; });
    return map;
  }, []);
}

export async function liveDays(): Promise<DayEntry[]> {
  return (await db.days.toArray()).filter((d) => !d.deleted);
}

/**
 * Writes days as they were given, noting for each answer whether it changed. For whole days that
 * come from a file; anything that changes a day it read earlier uses `updateDay` or `changeDays`.
 */
export async function saveDays(ds: DayEntry[]) {
  if (!ds.length) return;
  await db.transaction("rw", db.days, async () => {
    const cur = await db.days.bulkGet(ds.map((d) => d.date));
    await db.days.bulkPut(ds.map((d, i) => stamped(cur[i], d)));
  });
  changed();
}

/**
 * Changes one day starting from what is stored at this moment. Taps can come faster than the
 * screen refreshes, and a change built on what the screen shows would drop the tap before it.
 * `change` gives null when nothing is left in the day. Returns the day as it is stored now.
 */
export async function updateDay(date: string, change: (d: DayEntry) => DayEntry | null): Promise<DayEntry | undefined> {
  let wrote = false;
  const out = await db.transaction("rw", db.days, async () => {
    const cur = await db.days.get(date), now = new Date().toISOString();
    const next = change(cur && !cur.deleted ? cur : { date, updatedAt: "" });
    if ((!next || !flat(next).size) && (!cur || cur.deleted)) return undefined;
    const put = stamped(cur, next ? { ...next, date, updatedAt: now } : { date, deleted: true, updatedAt: now });
    if (cur && sameDay(cur, put)) return cur.deleted ? undefined : cur;
    await db.days.put(put);
    wrote = true;
    return put.deleted ? undefined : put;
  });
  if (wrote) changed();
  return out;
}

/** Changes several days at once, computed from what is stored at this moment. Returns the days that were written. */
export async function changeDays(make: (days: DaysMap) => DayEntry[]): Promise<DayEntry[]> {
  const out = await db.transaction("rw", db.days, async () => {
    const all = new Map((await db.days.toArray()).map((d) => [d.date, d]));
    const next = make(Object.fromEntries([...all].filter(([, d]) => !d.deleted))).map((d) => stamped(all.get(d.date), d));
    await db.days.bulkPut(next);
    return next;
  });
  if (out.length) changed();
  return out;
}

export async function deleteDay(date: string) {
  await db.transaction("rw", db.days, async () => { await db.days.put(stamped(await db.days.get(date), { date, deleted: true, updatedAt: new Date().toISOString() })); });
  changed();
}

export interface WipeChoice { days: boolean; diary: boolean; watch: boolean }

/** Deletes the chosen kinds of records; tombstones carry the deletion to the account and other devices. */
export async function deleteRecords(what: WipeChoice) {
  const now = new Date().toISOString();
  await db.transaction("rw", db.days, db.items, async () => {
    if (what.days) await db.days.bulkPut((await db.days.toArray()).filter((d) => !d.deleted).map((d) => ({ date: d.date, deleted: true as const, updatedAt: now })));
    const kinds = new Set<Item["kind"]>([...(what.diary ? ["diary" as const] : []), ...(what.watch ? ["workout" as const, "hmonth" as const] : [])]);
    const items = (await db.items.toArray()).filter((i) => !i.deleted && kinds.has(i.kind));
    await db.items.bulkPut(items.map((i) => ({ id: i.id, kind: i.kind, deleted: true, updatedAt: now }) as Item));
  });
  changed();
}

export const liveItems = async () => (await db.items.toArray()).filter((i) => !i.deleted);

const live = <T extends { deleted?: true }>(v: T | undefined) => (v && !v.deleted ? v : undefined);

export async function getSyncConfig(): Promise<SyncConfig | undefined> {
  return live((await db.meta.get("sync"))?.value as SyncConfig | undefined);
}

/** Forgets the old GitHub connection, here and (through the account) on the other devices. */
export async function forgetSyncConfig() {
  await db.meta.put({ key: "sync", value: { provider: "github", repo: "", token: "", path: "", deleted: true, updatedAt: new Date().toISOString() } });
  changed();
}

export const useOldCopyResult = () => useLiveQuery(async () => (await db.meta.get("oldCopy"))?.value as OldCopyResult | undefined, []);

export function useSyncConfig(): SyncConfig | null | undefined {
  return useLiveQuery(async () => live((await db.meta.get("sync"))?.value as SyncConfig | undefined) ?? null, []);
}

/** Live (not deleted) items of one kind; undefined while loading. */
export function useItems<K extends Item["kind"]>(kind: K): Extract<Item, { kind: K }>[] | undefined {
  return useLiveQuery(async () => {
    const all = await db.items.where("kind").equals(kind).toArray();
    return all.filter((i) => !i.deleted) as Extract<Item, { kind: K }>[];
  }, [kind]);
}

export const newId = (prefix: string) => prefix + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export async function saveItem(item: Item) {
  await db.items.put({ ...item, updatedAt: new Date().toISOString() });
  changed();
}

export async function saveItems(items: Item[]) {
  if (!items.length) return;
  await db.items.bulkPut(items);
  changed();
}

export async function deleteItem(item: Item) {
  // Keep a tombstone so the deletion reaches other devices.
  await db.items.put({ id: item.id, kind: item.kind, deleted: true, updatedAt: new Date().toISOString() } as Item);
  changed();
}

export async function getSheetsConfig(): Promise<SheetsConfig | undefined> {
  return live((await db.meta.get("sheets"))?.value as SheetsConfig | undefined);
}

export async function setSheetsConfig(value: SheetsConfig | null, keepStamp = false) {
  const now = new Date().toISOString();
  if (value) await db.meta.put({ key: "sheets", value: keepStamp ? value : { ...value, updatedAt: now } });
  else await db.meta.put({ key: "sheets", value: { url: "", deleted: true, updatedAt: now } });
  if (!keepStamp) changed();
}

export function useSheetsConfig(): SheetsConfig | null | undefined {
  return useLiveQuery(async () => live((await db.meta.get("sheets"))?.value as SheetsConfig | undefined) ?? null, []);
}

/** Stored connection records (including removals), for account sync. */
export async function getSecrets(): Promise<Record<string, Secret>> {
  let sync = (await db.meta.get("sync"))?.value as SyncConfig | undefined;
  let sheets = (await db.meta.get("sheets"))?.value as SheetsConfig | undefined;
  const stamped = stampLegacy(sync, sheets);
  if (stamped?.sync) { sync = stamped.sync; await db.meta.put({ key: "sync", value: sync }); }
  if (stamped?.sheets) { sheets = stamped.sheets; await db.meta.put({ key: "sheets", value: sheets }); }
  return connectionRecords(sync, sheets);
}

/** Applies a connection record that came from the account. */
export async function putSecret(id: string, v: Secret) {
  if (id === "sync") await db.meta.put({ key: "sync", value: v.deleted ? { provider: "github", repo: "", token: "", path: "", deleted: true, updatedAt: v.updatedAt } : (v as unknown as SyncConfig) });
  if (id === "sheets") await db.meta.put({ key: "sheets", value: v.deleted ? { url: "", deleted: true, updatedAt: v.updatedAt } : (v as unknown as SheetsConfig) });
}

export async function getHealthState(): Promise<HealthState | undefined> {
  return (await db.meta.get("health"))?.value as HealthState | undefined;
}
export async function setHealthState(value: HealthState) {
  await db.meta.put({ key: "health", value });
}
export function useHealthState(): HealthState | null | undefined {
  return useLiveQuery(async () => ((await db.meta.get("health"))?.value as HealthState | undefined) ?? null, []);
}

/**
 * One-time data fixes, each run once per device.
 * pace-auto-1: walking pace used to be set to "light" automatically for watch walks;
 * it carried no information, so it is cleared everywhere (the user sets it by hand when it matters).
 * diary-share-1: diary entries go to Claude by default now; earlier ones are switched on once.
 */
export async function runMigrations() {
  const done = ((await db.meta.get("migrations"))?.value as string[] | undefined) ?? [];
  const mark = async (name: string) => { done.push(name); await db.meta.put({ key: "migrations", value: [...done] }); };
  if (!done.includes("pace-auto-1")) {
    const now = new Date().toISOString();
    const fix = (await db.days.toArray()).filter((d) => !d.deleted && d.walkIntensity === "light").map((d) => {
      const { walkIntensity: _w, ...rest } = d;
      return { ...rest, updatedAt: now };
    });
    if (fix.length) await saveDays(fix);
    await mark("pace-auto-1");
  }
  if (!done.includes("diary-share-1")) {
    await saveItems(shareAllDiary(await db.items.where("kind").equals("diary").toArray()));
    await mark("diary-share-1");
  }
}
