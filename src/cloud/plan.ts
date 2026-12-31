import { mergeDays, mergeSettings } from "../lib/merge";
import type { DayEntry, Item, Settings, SheetsConfig, SyncConfig } from "../lib/types";

export type RowKind = "day" | "item" | "settings" | "secret";
export interface Row { kind: RowKind; id: string; data: { updatedAt: string } & Record<string, unknown>; updated_at: string; server_at?: string }

/** Connection details that should follow the account: GitHub data repo and the Google Sheet. */
export interface Secret { updatedAt: string; deleted?: true; [k: string]: unknown }

export interface LocalSnapshot {
  days: DayEntry[];
  items: Item[];
  settings: Settings | null;
  secrets: Record<string, Secret>;
}

export interface Plan {
  days: DayEntry[];
  items: Item[];
  settings: Settings | null;
  secrets: Record<string, Secret>;
  push: Row[];
  /** Version (updatedAt) of each record as the server now has it, keyed "kind:id". */
  synced: Record<string, string>;
}

const key = (kind: RowKind, id: string) => `${kind}:${id}`;

/**
 * One sync round. Records changed on the server since the last pull replace older local
 * copies; local records whose version differs from what the server last had are pushed,
 * unless the server just sent a newer one. A day changed on both sides is put together answer
 * by answer: the watch's steps written here must not wipe out the evening filled in elsewhere.
 * The settings are put together the same way.
 * Deletions travel as tombstones.
 */
export function planSync(local: LocalSnapshot, remote: Row[], syncedBefore: Record<string, string>): Plan {
  const synced = { ...syncedBefore };
  const remoteBy = new Map(remote.map((r) => [key(r.kind, r.id), r]));
  const out: Plan = { days: [], items: [], settings: null, secrets: {}, push: [], synced };
  const days = new Map(local.days.map((d) => [d.date, d]));
  const items = new Map(local.items.map((i) => [i.id, i]));
  /** Days changed on both sides: what to write to the account, or null when it already has it all. */
  const joined = new Map<string, DayEntry | null>();
  let settings = local.settings;

  for (const r of remote) {
    synced[key(r.kind, r.id)] = r.data.updatedAt;
    if (r.kind === "day") {
      const l = days.get(r.id), theirs = r.data as unknown as DayEntry;
      if (l && syncedBefore[key("day", r.id)] !== l.updatedAt && l.updatedAt !== theirs.updatedAt) {
        const both = mergeDays(l, theirs);
        if (both !== l) out.days.push(both);
        joined.set(r.id, both === theirs ? null : both);
      } else if (!l || theirs.updatedAt > l.updatedAt) out.days.push(theirs);
    } else if (r.kind === "item") {
      const l = items.get(r.id);
      if (!l || r.data.updatedAt > l.updatedAt) out.items.push(r.data as unknown as Item);
    } else if (r.kind === "settings") {
      const theirs = r.data as unknown as Settings;
      settings = local.settings ? mergeSettings(local.settings, theirs) : theirs;
      if (settings !== local.settings) out.settings = settings;
    } else {
      const l = local.secrets[r.id];
      if (!l || r.data.updatedAt > l.updatedAt) out.secrets[r.id] = r.data as Secret;
    }
  }

  const consider = (kind: RowKind, id: string, data: { updatedAt: string }) => {
    const k = key(kind, id);
    const r = remoteBy.get(k);
    if (synced[k] === data.updatedAt) return;
    if (r && r.data.updatedAt >= data.updatedAt) return;
    out.push.push({ kind, id, data: data as Row["data"], updated_at: data.updatedAt });
  };
  for (const d of local.days) {
    const j = joined.get(d.date);
    if (j === undefined) consider("day", d.date, d);
    else if (j) out.push.push({ kind: "day", id: j.date, data: j as unknown as Row["data"], updated_at: j.updatedAt });
  }
  for (const i of local.items) consider("item", i.id, i);
  if (settings) consider("settings", "main", settings);
  for (const [id, s] of Object.entries(local.secrets)) consider("secret", id, s);
  return out;
}

/**
 * The rows to write, after a last look at what the account holds for them now. A version this
 * device hasn't seen was written by another one a moment ago: a day and the settings are put
 * together with it (`days` and `settings` hold the result for this device), anything else is left
 * alone when theirs is newer.
 */
export function settle(rows: Row[], server: Row[], seen: Record<string, string>): { write: Row[]; days: DayEntry[]; settings?: Settings } {
  const there = new Map(server.map((r) => [key(r.kind, r.id), r]));
  const out: { write: Row[]; days: DayEntry[]; settings?: Settings } = { write: [], days: [] };
  for (const r of rows) {
    const k = key(r.kind, r.id), s = there.get(k);
    if (!s || s.data.updatedAt === seen[k]) { out.write.push(r); continue; }
    if (r.kind === "settings") {
      const ours = r.data as unknown as Settings, theirs = s.data as unknown as Settings, both = mergeSettings(ours, theirs);
      if (both !== ours) out.settings = both;
      if (both !== theirs) out.write.push({ ...r, data: both as unknown as Row["data"], updated_at: both.updatedAt });
      continue;
    }
    if (r.kind !== "day") { if (!(Date.parse(s.updated_at) > Date.parse(r.updated_at))) out.write.push(r); continue; }
    const ours = r.data as unknown as DayEntry, theirs = s.data as unknown as DayEntry, both = mergeDays(ours, theirs);
    if (both !== ours) out.days.push(both);
    if (both !== theirs) out.write.push({ ...r, data: both as unknown as Row["data"], updated_at: both.updatedAt });
  }
  return out;
}

/** Stamp for connections set up before accounts existed and never used: any real change wins. */
export const LEGACY_STAMP = "2000-01-01T00:00:00.000Z";

/**
 * Connections set up before accounts existed carry no updatedAt. They get one once, from when
 * they last worked on this device (so the device that used them most recently wins a tie).
 * Returns the stamped configs to store, or null when nothing needs stamping.
 */
export function stampLegacy(sync: SyncConfig | undefined, sheets: SheetsConfig | undefined) {
  const out: { sync?: SyncConfig; sheets?: SheetsConfig } = {};
  if (sync && !sync.updatedAt && sync.token) out.sync = { ...sync, updatedAt: sync.lastSyncAt ?? LEGACY_STAMP };
  if (sheets && !sheets.updatedAt && sheets.url) out.sheets = { ...sheets, updatedAt: sheets.lastSentAt ?? LEGACY_STAMP };
  return out.sync || out.sheets ? out : null;
}

/** What of each connection travels with the account; per-device bookkeeping (last run, errors) stays. */
export function connectionRecords(sync: SyncConfig | undefined, sheets: SheetsConfig | undefined): Record<string, Secret> {
  const out: Record<string, Secret> = {};
  if (sync?.updatedAt) out.sync = sync.deleted ? { deleted: true, updatedAt: sync.updatedAt } : { provider: sync.provider, repo: sync.repo, token: sync.token, path: sync.path, updatedAt: sync.updatedAt };
  if (sheets?.updatedAt) out.sheets = sheets.deleted ? { deleted: true, updatedAt: sheets.updatedAt } : { url: sheets.url, updatedAt: sheets.updatedAt };
  return out;
}
