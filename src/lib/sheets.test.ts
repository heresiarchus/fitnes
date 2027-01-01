import { describe, expect, it } from "vitest";
import { DEFAULT_HABITS } from "./habits";
import { buildSheets, isScriptUrl, sheetsHash } from "./sheets";
import type { DayEntry, Item } from "./types";

const u = "2026-11-11T10:00:00.000Z";
const days: DayEntry[] = [
  { date: "2026-11-11", updatedAt: u, weight: 136.2, weightCond: "morning", weightTime: "07:40", steps: 5200, feel: 4, positive: "прогулявся",
    partnerHere: false, nightEpisode: true, strength: [{ id: "chair", sets: 1, reps: 15 }, { name: "Планка", sets: 1, reps: 3, kg: 0 }],
    bp: { m1: { sys: 132, dia: 84, pulse: null } }, bpEpisodes: [{ time: "03:10", sys: 150, dia: 95, pulse: 110 }],
    habitLog: [{ habitId: "eat_before_pc", status: "no", reasonIfNo: "пізно", extra: { atPc: "з упаковки" } }] },
  { date: "2026-11-10", updatedAt: u, noWeight: true },
  { date: "2026-11-09", updatedAt: u, deleted: true },
];
const items: Item[] = [
  { id: "d1", kind: "diary", date: "2026-11-11", event: "секрет", share: false, createdAt: u, updatedAt: u },
  { id: "d2", kind: "diary", date: "2026-11-11", event: "можна", feeling: "добре", share: true, createdAt: u, updatedAt: u },
  { id: "t1", kind: "task", title: "Терапевт", dueDate: "2026-11-20", updatedAt: u },
  { id: "t2", kind: "task", title: "x", updatedAt: u, deleted: true },
];

describe("buildSheets", () => {
  const p = buildSheets(days, items, DEFAULT_HABITS, new Date(u));
  it("writes days oldest first, skips deleted, leaves empty cells empty", () => {
    const t = p.sheets["Дні"];
    expect(t.rows.map((r) => r[0])).toEqual(["2026-11-11", "2026-11-10"]);
    const row = Object.fromEntries(t.header.map((h, i) => [h, t.rows[0][i]]));
    expect(row).toMatchObject({ weight: 136.2, weightTime: "07:40", steps: 5200, feel: 4, positive: "", partnerHere: "no", nightEpisode: "yes", walkMin: "", dayType: "" });
    expect(t.rows[1][t.header.indexOf("noWeight")]).toBe("yes");
    expect(t.rows.every((r) => r.length === t.header.length)).toBe(true);
    expect(t.textCols).toContain(1);
  });
  it("describes each day in words for Claude, without empty days", () => {
    const t = p.sheets["Для Claude"];
    expect(t.header).toEqual(["date", "day"]);
    expect(t.textCols).toEqual([1, 2]);
    expect(t.rows.map((r) => r[0])).toEqual(["2026-11-11"]);
    const day = String(t.rows[0][1]);
    expect(day).toContain("вага 136.2 кг (зранку)");
    expect(day).toContain("кроки 5200");
    expect(day).toContain("тиск зранку 132/84");
    expect(day).toContain("тиск під час епізоду 03:10 150/95 пульс 110");
    expect(day).toContain("самопочуття 4/5");
    expect(day).not.toContain("прогулявся");
  });
  it("splits strength, pressure and habits into their own sheets", () => {
    expect(p.sheets["Силова"].rows).toEqual([["2026-11-11", "chair", 1, 15, ""], ["2026-11-11", "Планка", 1, 3, 0]]);
    expect(p.sheets["Тиск"].rows).toEqual([["2026-11-11", "m1", "", 132, 84, "", ""], ["2026-11-11", "", "03:10", 150, 95, 110, "yes"]]);
    const h = p.sheets["Звички"];
    expect(h.header).toEqual(["date", "habitId", "status", "detail", "reasonIfNo", "kind", "minutes", "what", "atPc", "value", "unit", "text"]);
    expect(h.rows).toEqual([["2026-11-11", "eat_before_pc", "no", "", "пізно", "", "", "", "з упаковки", "", "", ""]]);
  });
  it("lists every illness reading: temperatures in their own sheet, pressure with the rest", () => {
    const sick: DayEntry[] = [
      { date: "2026-12-12", updatedAt: u, ill: true, temps: [{ time: "08:10", value: 37.2 }, { time: "19:40", value: 38.1 }],
        sickBps: [{ time: "19:45", sys: 135, dia: 88, pulse: 92 }] },
      // Older entries kept one reading.
      { date: "2026-12-11", updatedAt: u, ill: true, temp: 37.5, tempTime: "21:00" },
    ];
    const q = buildSheets(sick, [], [], new Date("2026-12-12T12:00:00Z"));
    expect(q.sheets["Температура"].rows).toEqual([["2026-12-12", "08:10", 37.2], ["2026-12-12", "19:40", 38.1], ["2026-12-11", "21:00", 37.5]]);
    expect(q.sheets["Тиск"].rows).toEqual([["2026-12-12", "ill", "19:45", 135, 88, 92, ""]]);
    const t = q.sheets["Дні"];
    const row = Object.fromEntries(t.header.map((h, i) => [h, t.rows[0][i]]));
    expect(row).toMatchObject({ ill: "yes", tempMax: 38.1, temps: "08:10 37.2; 19:40 38.1", sickBp: "19:45 135/88 p92" });
    expect(t.rows[1][t.header.indexOf("tempMax")]).toBe(37.5);
  });
  it("shares diary text only when allowed, but counts every entry", () => {
    expect(p.sheets["Щоденник"].rows.map((r) => r[2])).toEqual(["можна"]);
    expect(p.sheets["Щоденник-лічильник"].rows).toEqual([["2026-11-11", 2]]);
    expect(JSON.stringify(p)).not.toContain("секрет");
    // Tasks were removed from the app; old records of that kind stay out of the sheet.
    expect(p.sheets["Справи"]).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain("прогулявся");
    const shared: Item[] = [...items, { id: "dd-2026-11-11", kind: "diary", date: "2026-11-11", event: "прогулявся", share: true, createdAt: u, updatedAt: u }];
    const t = buildSheets(days, shared, DEFAULT_HABITS, new Date(u)).sheets["Дні"];
    expect(t.rows[0][t.header.indexOf("positive")]).toBe("прогулявся");
  });
  it("recognises an Apps Script web-app address", () => {
    expect(isScriptUrl(" https://script.google.com/macros/s/AKfycb_x-1/exec ")).toBe(true);
    expect(isScriptUrl("https://script.google.com/macros/s/AKfycb/dev")).toBe(false);
    expect(isScriptUrl("https://example.com/exec")).toBe(false);
  });
});

describe("recent window and archive", () => {
  it("keeps 90 days in Дні, older in the archive, newest first", () => {
    const now = new Date(2026, 10, 12, 12);
    const ds = ["2026-11-12", "2026-08-15", "2026-08-14", "2025-11-12"].map((date) => ({ date, updatedAt: "x", steps: 1 }));
    const p = buildSheets(ds, [], [], now);
    expect(p.sheets["Дні"].rows.map((r) => r[0])).toEqual(["2026-11-12", "2026-08-15"]);
    expect(p.sheets["Дні-архів"].rows.map((r) => r[0])).toEqual(["2026-08-14", "2025-11-12"]);
    expect(p.sheets["Годинник-дні"].rows[0]).toEqual(["2026-11-12", 1, "", "", "", "", "", ""]);
  });
});

describe("sending only changes", () => {
  it("gives the same fingerprint for the same tables, whenever they are built", () => {
    const h = (d: DayEntry[], at: string) => sheetsHash(buildSheets(d, items, DEFAULT_HABITS, new Date(at)));
    expect(h(days, "2026-11-11T10:00:00Z")).toBe(h(days, "2026-11-11T14:00:00Z"));
    expect(h([{ ...days[0], steps: 5201 }, ...days.slice(1)], "2026-11-11T10:00:00Z")).not.toBe(h(days, "2026-11-11T10:00:00Z"));
  });
});

describe("summaries for Claude", () => {
  it("averages a finished week and compares it with the one before", () => {
    // Weeks of 26 Oct and 2 Nov 2026; today is Wednesday 11 Nov.
    const wk = (from: number, month: number, steps: number, weight: number): DayEntry[] => Array.from({ length: 7 }, (_, i) => ({
      date: new Date(Date.UTC(2026, month, from + i)).toISOString().slice(0, 10), updatedAt: u, steps, weight, weightCond: "morning" as const, sleepMin: 420 }));
    const t = buildSheets([...wk(26, 9, 5000, 131), ...wk(2, 10, 6000, 130.5)], [], [], new Date(2026, 10, 11, 12)).sheets["Підсумки"];
    expect(t.header).toEqual(["period", "from", "to", "summary"]);
    expect(t.rows[0].slice(0, 3)).toEqual(["тиждень", "2026-11-02", "2026-11-08"]);
    expect(t.rows[0][3]).toBe("кроки 6000 за день (7 дн. із 7, +20% до попереднього); вага зранку 130.5 кг (7 дн. із 7, -0.5 до попереднього); сон 7 год (7 дн. із 7, 0 до попереднього)");
    const month = t.rows.find((r) => r[0] === "30 днів")!;
    expect(month.slice(1, 3)).toEqual(["2026-10-12", "2026-11-10"]);
    expect(String(month[3])).toContain("кроки 5500 за день (14 дн. із 30)");
  });
  it("says in one line what the good days have in common, from what may be read alone", () => {
    const day = (i: number) => new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10);
    const ds: DayEntry[] = Array.from({ length: 40 }, (_, i) => ({ date: day(i), updatedAt: u, feel: i % 2 ? 5 : 2, partnerHere: i % 2 === 1 }));
    const note = (id: string, date: string, share: boolean): Item => ({ id, kind: "diary", date, event: "x", rating: 9, share, createdAt: u, updatedAt: u });
    const t = buildSheets(ds, [note("a", "2026-08-01", true), note("b", "2026-08-02", false)], [], new Date(2026, 10, 11, 12)).sheets["Підсумки"];
    const row = t.rows[t.rows.length - 1];
    expect(row.slice(0, 3)).toEqual(["увесь час", "2026-08-01", "2026-10-10"]);
    expect(String(row[3])).toMatch(/^гарних днів 21 із 41 \(самопочуття 4 або 5, 1 дн\. за оцінкою щоденника\); частіше гарні, коли: дівчина поруч 100% проти 0% \(20 і 20 дн\.\)/);
    expect(buildSheets(ds.slice(0, 10), [], [], new Date(2026, 10, 11, 12)).sheets["Підсумки"].rows.some((r) => r[0] === "увесь час")).toBe(false);
  });
});
