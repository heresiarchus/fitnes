import { describe, expect, it } from "vitest";
import { planSync, type Row, settle } from "../cloud/plan";
import { DEFAULT_SETTINGS } from "../db";
import { mergeSettings, stampedSettings } from "./merge";
import type { Settings } from "./types";

const at = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 28, h, m)).toISOString();
const write = (s: Settings, h: number, patch: Partial<Settings>) => stampedSettings(s, { ...s, ...patch }, at(h));
const plain = ({ stamps: _, updatedAt: __, ...s }: Settings) => s;
const base = write(DEFAULT_SETTINGS, 6, { stepGoal: 6000 });
const goal = (s: Settings, metric: string, target: number) => s.goals.map((g) => (g.metric === metric ? { ...g, target } : g));

describe("settings changed on two devices", () => {
  it("both changes stay, and every device comes to the same settings", () => {
    const phone = write(write(base, 9, { goals: goal(base, "steps", 9000) }), 10, { reminders: { ...base.reminders, evening: { ...base.reminders.evening, time: "22:00" } } });
    const computer = write(base, 11, { palette: "night", goals: goal(base, "sleepH", 8), habits: base.habits.map((h) => (h.id === "bed_2330" ? { ...h, enabled: true } : h)) });
    const both = mergeSettings(phone, computer);
    expect(plain(both)).toEqual({ ...plain(computer), goals: goal({ ...base, goals: goal(base, "steps", 9000) }, "sleepH", 8), reminders: phone.reminders });
    expect(mergeSettings(computer, phone)).toEqual(both);
    expect(mergeSettings(both, phone)).toBe(both);
  });
  it("a habit added on one and one removed on the other; the order set last holds", () => {
    const own = { id: "habit-1", title: "Вода", minVersion: "", enabled: true, remind: null };
    const start = write(base, 7, { habits: [...base.habits, own] });
    const phone = write(start, 9, { habits: start.habits.filter((h) => h.id !== "habit-1") });
    const computer = write(start, 8, { habits: [{ ...own, id: "habit-2" }, ...start.habits] });
    const ids = mergeSettings(phone, computer).habits.map((h) => h.id);
    expect(ids).toEqual([...base.habits.map((h) => h.id), "habit-2"]);
    expect(mergeSettings(computer, phone).habits.map((h) => h.id)).toEqual(ids);
  });
  it("something chosen on a new device before signing in doesn't take the account's settings back to the defaults", () => {
    const account = write(base, 8, { palette: "night", heightCm: 180 }), fresh = write(DEFAULT_SETTINGS, 20, { theme: "dark" });
    expect(plain(mergeSettings(fresh, account))).toEqual({ ...plain(account), theme: "dark" });
  });
  it("a copy from before the times were noted, or written by an older version, counts as a whole", () => {
    const old: Settings = { ...DEFAULT_SETTINGS, palette: "night", updatedAt: at(12) };
    expect(mergeSettings(old, write(base, 10, { theme: "dark" })).palette).toBe("night");
    expect(mergeSettings(old, write({ ...old }, 13, { theme: "dark" }))).toMatchObject({ palette: "night", theme: "dark" });
    expect(mergeSettings({ ...base, theme: "light", updatedAt: at(14) }, write(base, 13, { theme: "dark" })).theme).toBe("light");
  });
  it("a sync round takes theirs and sends ours, also when theirs came a moment ago", () => {
    const phone = write(base, 9, { theme: "dark" }), computer = write(base, 11, { palette: "night" });
    const row: Row = { kind: "settings", id: "main", data: computer as unknown as Row["data"], updated_at: computer.updatedAt };
    const p = planSync({ days: [], items: [], settings: phone, secrets: {} }, [row], { "settings:main": base.updatedAt });
    expect(p.settings).toMatchObject({ theme: "dark", palette: "night" });
    expect(p.push.map((r) => r.data)).toEqual([p.settings]);
    // The computer then takes it as it is, and has nothing to add.
    const q = planSync({ days: [], items: [], settings: computer, secrets: {} }, p.push, { "settings:main": computer.updatedAt });
    expect([q.settings, q.push]).toEqual([p.settings, []]);
    const s = settle([{ ...row, data: phone as unknown as Row["data"], updated_at: phone.updatedAt }], [row], { "settings:main": base.updatedAt });
    expect(s.settings).toEqual(p.settings);
    expect(s.write.map((r) => r.data)).toEqual([p.settings]);
  });
});
