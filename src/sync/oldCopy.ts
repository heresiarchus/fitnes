import { useSyncExternalStore } from "react";
import { type CloudState, db, forgetSyncConfig, getSettings, getSyncConfig, putSyncedSettings } from "../db";
import { mergeDays } from "../lib/merge";
import type { DayEntry, Item, Settings, SyncConfig } from "../lib/types";

/**
 * Before accounts existed, records were kept in a file in a private GitHub repository.
 * A device that still has that connection reads the file one last time, brings into the
 * account whatever only the file has, checks that the account really holds it all, and only
 * then forgets the connection. The file itself is never changed.
 */
export interface OldCopy { days: DayEntry[]; items: Item[]; settings: Settings | null }
export type OldCopyError = "auth" | "notfound" | "network" | "format";
export interface OldCopyStatus { state: "waiting" | "moving" | "error"; error?: OldCopyError }

class ReadError extends Error {
  constructor(public code: OldCopyError) { super(code); }
}

let status: OldCopyStatus = { state: "waiting" };
const listeners = new Set<() => void>();
const setStatus = (s: OldCopyStatus) => { status = s; listeners.forEach((l) => l()); };
export const useOldCopy = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => status);

export function parseOldCopy(text: string): OldCopy {
  const data = JSON.parse(text) as { format?: string; days?: unknown[]; items?: unknown[]; settings?: Settings | null };
  if (data.format !== "fitnes-sync" || !Array.isArray(data.days)) throw new ReadError("format");
  const ok = (x: unknown, id: "date" | "id") => !!x && typeof (x as Record<string, unknown>)[id] === "string" && typeof (x as Record<string, unknown>).updatedAt === "string";
  return {
    days: data.days.filter((d) => ok(d, "date")) as DayEntry[],
    items: (Array.isArray(data.items) ? data.items : []).filter((i) => ok(i, "id")) as Item[],
    settings: data.settings?.updatedAt ? data.settings : null,
  };
}

/** Records the file has in a newer version than this device, or that are missing here. */
export function onlyInOldCopy(file: OldCopy, local: OldCopy): OldCopy {
  const days = new Map(local.days.map((d) => [d.date, d.updatedAt])), items = new Map(local.items.map((i) => [i.id, i.updatedAt]));
  return {
    days: file.days.filter((d) => d.updatedAt > (days.get(d.date) ?? "")),
    items: file.items.filter((i) => i.updatedAt > (items.get(i.id) ?? "")),
    settings: file.settings && file.settings.updatedAt > (local.settings?.updatedAt ?? "") ? file.settings : null,
  };
}

/** Whether the account holds everything in the file, in the same or a newer version. */
export function accountHasAll(file: OldCopy, synced: Record<string, string>): boolean {
  const has = (key: string, at: string) => (synced[key] ?? "") >= at;
  return file.days.every((d) => has(`day:${d.date}`, d.updatedAt)) && file.items.every((i) => has(`item:${i.id}`, i.updatedAt))
    && (!file.settings || has("settings:main", file.settings.updatedAt));
}

async function call(cfg: SyncConfig, path: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`https://api.github.com/repos/${cfg.repo}${path}`, { cache: "no-store", headers: { Authorization: "Bearer " + cfg.token, Accept: "application/vnd.github+json" } });
  } catch { throw new ReadError("network"); }
  if (res.ok) return res;
  if (res.status === 401) throw new ReadError("auth");
  if (res.status === 404) throw new ReadError("notfound");
  // 403 is also GitHub's answer to too many requests; a refused token gets 401 or 404.
  throw new ReadError("network");
}

const decode = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

/** The file's text, or null when the repository is there but the file isn't. */
async function read(cfg: SyncConfig): Promise<string | null> {
  try {
    const j = (await (await call(cfg, `/contents/${cfg.path.split("/").map(encodeURIComponent).join("/")}`)).json()) as { sha: string; content?: string; encoding?: string };
    if (j.encoding === "base64" && j.content) return decode(j.content);
    // Files over 1 MB come without content.
    return decode(((await (await call(cfg, `/git/blobs/${j.sha}`)).json()) as { content: string }).content);
  } catch (e) {
    if (!(e instanceof ReadError) || e.code !== "notfound") throw e;
    await call(cfg, "");
    return null;
  }
}

let running = false;
/** Something only the user can settle (a dead token): not asked again until the app restarts. */
let stuck = false;
/** Records brought in so far; the check that they arrived may need another round. */
let total = 0;

/** Runs after every successful account sync; does nothing once the old connection is gone. */
export async function retireOldCopy(sync: () => Promise<void>, retry = false): Promise<void> {
  if (running || (stuck && !retry)) return;
  const cfg = await getSyncConfig();
  if (!cfg) return;
  running = true;
  stuck = false;
  setStatus({ state: "moving" });
  try {
    const text = await read(cfg);
    let added = 0;
    if (text != null) {
      let file: OldCopy;
      try { file = parseOldCopy(text); } catch { throw new ReadError("format"); }
      const extra = onlyInOldCopy(file, { days: await db.days.toArray(), items: await db.items.toArray(), settings: await getSettings() });
      added = extra.days.filter((d) => !d.deleted).length + extra.items.filter((i) => !i.deleted).length;
      await db.transaction("rw", db.days, db.items, async () => {
        for (const d of extra.days) { const cur = await db.days.get(d.date); await db.days.put(cur ? mergeDays(cur, d) : d); }
        for (const i of extra.items) { const cur = await db.items.get(i.id); if (!cur || cur.updatedAt < i.updatedAt) await db.items.put(i); }
      });
      if (extra.settings) await putSyncedSettings(extra.settings);
      if (extra.days.length || extra.items.length || extra.settings) await sync();
      const account = (await db.meta.get("cloud"))?.value as CloudState | undefined;
      // Not everything has arrived yet: the next sync checks again.
      if (!account || !accountHasAll(file, account.synced)) { total += added; setStatus({ state: "waiting" }); return; }
    }
    await db.meta.put({ key: "oldCopy", value: { at: new Date().toISOString(), added: total + added } });
    // Removed for the account too, so the token leaves every device.
    await forgetSyncConfig();
    setStatus({ state: "waiting" });
  } catch (e) {
    const code = e instanceof ReadError ? e.code : "network";
    stuck = code !== "network";
    setStatus({ state: "error", error: code });
  } finally {
    running = false;
  }
}
