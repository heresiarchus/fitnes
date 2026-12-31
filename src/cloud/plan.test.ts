import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { connectionRecords, LEGACY_STAMP, planSync, settle, stampLegacy, type Row } from "./plan";

const day = (date: string, updatedAt: string, extra = {}) => ({ date, updatedAt, ...extra });
const row = (kind: Row["kind"], id: string, data: Row["data"]): Row => ({ kind, id, data, updated_at: data.updatedAt, server_at: "s" });

describe("account sync plan", () => {
  it("first sync on a device: takes the server's days, pushes only local ones it lacks", () => {
    const local = { days: [day("2026-11-15", "t5", { steps: 1 }), day("2026-11-16", "t6", { steps: 2 })], items: [], settings: null, secrets: {} };
    const remote = [row("day", "2026-11-15", day("2026-11-15", "t9", { steps: 9 })), row("day", "2026-11-14", day("2026-11-14", "t4"))];
    const p = planSync(local, remote, {});
    expect(p.days.map((d) => d.date)).toEqual(["2026-11-15", "2026-11-14"]);
    expect(p.push.map((r) => r.id)).toEqual(["2026-11-16"]);
    expect(p.synced["day:2026-11-15"]).toBe("t9");
  });
  it("doesn't push back what came from the server, pushes local edits", () => {
    const synced = { "day:2026-11-15": "t9" };
    const unchanged = planSync({ days: [day("2026-11-15", "t9")], items: [], settings: null, secrets: {} }, [], synced);
    expect(unchanged.push).toEqual([]);
    const edited = planSync({ days: [day("2026-11-15", "t10", { feel: 4 })], items: [], settings: null, secrets: {} }, [], synced);
    expect(edited.push.map((r) => [r.id, r.updated_at])).toEqual([["2026-11-15", "t10"]]);
  });
  it("the evening filled in on one device survives the watch's steps written by another", () => {
    const d = "2026-12-28", before = { date: d, steps: 5000, updatedAt: `${d}T18:00:00.000Z` };
    const evening = { ...before, weight: 90, feel: 4, energyPm: 3, updatedAt: `${d}T21:30:00.000Z` };
    const morning = { ...before, steps: 6200, updatedAt: "2026-12-29T06:00:00.000Z" };
    const seen = { ["day:" + d]: before.updatedAt };
    const phone = planSync({ days: [morning], items: [], settings: null, secrets: {} }, [row("day", d, evening)], seen);
    const both = phone.days[0];
    expect(both).toMatchObject({ steps: 6200, weight: 90, feel: 4, energyPm: 3 });
    expect(phone.push[0].data).toEqual(both);
    // The other device takes the result as it is and has nothing to send back.
    const computer = planSync({ days: [evening], items: [], settings: null, secrets: {} }, [row("day", d, both as unknown as Row["data"])], { ["day:" + d]: evening.updatedAt });
    expect(computer.days).toEqual([both]);
    expect(computer.push).toEqual([]);
  });
  it("carries settings, items, tombstones and connections", () => {
    const settings = { ...DEFAULT_SETTINGS, palette: "night" as const, updatedAt: "t2" };
    const p = planSync(
      { days: [day("2026-11-01", "t3", { deleted: true })], items: [{ id: "task-1", kind: "task", title: "ЕКГ", updatedAt: "t1" }], settings: { ...DEFAULT_SETTINGS, updatedAt: "t1" }, secrets: {} },
      [row("settings", "main", settings), row("secret", "sheets", { url: "https://script.google.com/macros/s/x/exec", updatedAt: "t1" })],
      {},
    );
    expect(p.settings?.palette).toBe("night");
    expect(p.secrets.sheets.url).toContain("script.google.com");
    expect(p.push.map((r) => `${r.kind}:${r.id}`)).toEqual(["day:2026-11-01", "item:task-1"]);
  });
});

describe("writing to the account", () => {
  const at = (h: number) => `2026-11-15T${h}:00:00.000Z`;
  it("leaves alone a record another device wrote later", () => {
    const mine = [row("settings", "main", { updatedAt: at(10) }), row("item", "d2", { updatedAt: at(12) }), row("item", "d1", { updatedAt: at(11) })];
    // The database answers in its own notation of the same moments.
    const server = [{ ...row("settings", "main", { updatedAt: at(11) }), updated_at: "2026-11-15T11:00:00+00:00" }, { ...row("item", "d2", { updatedAt: at(12) }), updated_at: "2026-11-15T12:00:00+00:00" }];
    expect(settle(mine, server, {}).write.map((r) => r.id)).toEqual(["d2", "d1"]);
  });
  it("puts a day together with a version written a moment ago", () => {
    const mine = row("day", "2026-11-15", day("2026-11-15", at(12), { steps: 6200 })), theirs = row("day", "2026-11-15", day("2026-11-15", at(11), { steps: 5000, feel: 4 }));
    const r = settle([mine], [theirs], { "day:2026-11-15": at(9) });
    expect(r.write[0].data).toMatchObject({ steps: 6200, feel: 4 });
    expect(r.days[0]).toEqual(r.write[0].data);
    // The version this device already took in is simply replaced.
    expect(settle([mine], [theirs], { "day:2026-11-15": at(11) })).toEqual({ write: [mine], days: [] });
  });
});

describe("connections set up before accounts", () => {
  const gh = { provider: "github" as const, repo: "me/data", token: "t", path: "data.json" };
  it("get a one-time stamp from their last use, so they reach the account", () => {
    const st = stampLegacy({ ...gh, lastSyncAt: "2026-11-15T10:00:00.000Z" }, { url: "https://script/x" });
    expect(st?.sync?.updatedAt).toBe("2026-11-15T10:00:00.000Z");
    expect(st?.sheets?.updatedAt).toBe(LEGACY_STAMP);
    const recs = connectionRecords(st!.sync, st!.sheets);
    expect(recs.sync).toEqual({ ...gh, updatedAt: "2026-11-15T10:00:00.000Z" });
    expect(recs.sheets).toEqual({ url: "https://script/x", updatedAt: LEGACY_STAMP });
    const plan = planSync({ days: [], items: [], settings: null, secrets: recs }, [], {});
    expect(plan.push.map((r) => r.id).sort()).toEqual(["sheets", "sync"]);
  });
  it("leave stamped and empty ones alone", () => {
    expect(stampLegacy({ ...gh, updatedAt: "2026-11-16T00:00:00.000Z" }, undefined)).toBeNull();
    expect(stampLegacy({ ...gh, token: "" }, { url: "" })).toBeNull();
  });
  it("lose to a connection changed on purpose on another device", () => {
    const local = connectionRecords(stampLegacy(gh, undefined)!.sync, undefined);
    const remote = [{ kind: "secret" as const, id: "sync", data: { ...gh, token: "new", updatedAt: "2026-11-16T08:00:00.000Z" }, updated_at: "2026-11-16T08:00:00.000Z", server_at: "2026-11-16T08:00:01.000Z" }];
    const plan = planSync({ days: [], items: [], settings: null, secrets: local }, remote, {});
    expect(plan.secrets.sync?.token).toBe("new");
    expect(plan.push).toEqual([]);
  });
});
