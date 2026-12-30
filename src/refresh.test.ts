import { beforeEach, expect, it, vi } from "vitest";

/** A round without the screen: what happens to the rest when one part fails. */
const h = vi.hoisted(() => ({ calls: [] as string[], state: undefined as Record<string, unknown> | undefined, read: async () => {}, account: { state: "idle" } as { state: string; error?: string }, sync: async () => {}, due: true, send: "ok" }));
vi.stubGlobal("navigator", { onLine: true });
vi.mock("./db", () => ({
  runMigrations: async () => {}, getHealthState: async () => h.state, liveDays: async () => [{ date: "2026-12-28", updatedAt: "" }],
  getSettings: async () => ({ lang: "uk" }), db: { items: { where: () => ({ equals: () => ({ toArray: async () => [{ date: "2026-12-28" }, { date: "2026-12-27", deleted: true }] }) }) } },
}));
vi.mock("./health", () => ({ QUOTA: "quota", pullHealth: async () => { h.calls.push("watch"); await h.read(); } }));
vi.mock("./i18n", () => ({ loadLang: async () => {}, makeT: () => (k: string) => k }));
vi.mock("./native", () => ({ updateWidget: async () => { h.calls.push("widget"); }, syncEvening: async (_s: unknown, _d: unknown, _t: unknown, diary: Set<string>) => { h.calls.push(`evening ${[...diary].join()}`); } }));
vi.mock("./cloud/sync", () => ({ cloudSync: async () => { h.calls.push("account"); await h.sync(); }, cloudState: () => h.account }));
vi.mock("./sync/sheets", () => ({ sheetsDue: async () => h.due, sendSheets: async () => { h.calls.push("table"); return h.send; } }));
const { refreshAll } = await import("./refresh");
const EVENING = "evening 2026-12-28";

beforeEach(() => {
  Object.assign(h, { calls: [], state: { on: true, lastReadAt: "a" }, account: { state: "idle" }, sync: async () => {}, due: true, send: "ok" });
  h.read = async () => { h.state = { on: true, lastReadAt: "b" }; };
});

it("shows the watch's numbers before asking the network, and once more after it", async () => {
  expect(await refreshAll()).toEqual({ health: "ok", account: "ok", table: "ok" });
  expect(h.calls).toEqual(["watch", "widget", EVENING, "account", "widget", EVENING, "table"]);
});

it("tells apart a refusal, the read limit and a watch that isn't linked", async () => {
  h.read = async () => { h.state = { on: true, lastReadAt: "a", lastError: "steps: SecurityException" }; };
  expect(await refreshAll()).toMatchObject({ health: "error", account: "ok", error: "steps: SecurityException" });
  h.read = async () => { h.state = { on: true, lastReadAt: "a", lastError: "quota" }; };
  const limit = await refreshAll();
  expect(limit.health).toBe("quota");
  expect(limit.error).toBeUndefined();
  h.read = async () => { h.state = undefined; };
  expect((await refreshAll()).health).toBe("off");
});

it("goes on when a part breaks", async () => {
  h.read = async () => { throw new Error("no plugin"); };
  h.sync = async () => { throw new Error("no network"); };
  h.due = false;
  expect(await refreshAll()).toEqual({ table: "later", error: "no plugin; no network" });
  expect(h.calls).toEqual(["watch", "widget", EVENING, "account"]);
  // Without a network the account isn't "not set up".
  vi.stubGlobal("navigator", { onLine: false });
  Object.assign(h, { sync: async () => {}, account: { state: "off" }, due: true, send: "offline" });
  expect(await refreshAll()).toMatchObject({ account: "error", table: "error" });
  vi.stubGlobal("navigator", { onLine: true });
});
