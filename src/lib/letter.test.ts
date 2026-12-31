import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../db";
import { en as enTexts } from "../i18n/en";
import { fill, loadLang, makeT } from "../i18n";
import { andList, countWord, pluralForm, unitFor } from "../i18n/plural";
import { uk as ukTexts } from "../i18n/uk";
import { addDays, iso, parseIso } from "./date";
import { nextSteps, weekLetter } from "./letter";
import { en } from "./letter/en";
import { uk } from "./letter/uk";
import type { DayEntry, DaysMap, Settings } from "./types";
import { weeklySummary } from "./weekly";

const monday = new Date(2026, 11, 28);
const S: Settings = { ...DEFAULT_SETTINGS, weightGoal: 110 };
/** `n` days from `from`, each made by `f`. */
const run = (from: string, n: number, f: (i: number) => Partial<DayEntry>): DayEntry[] =>
  Array.from({ length: n }, (_, i) => ({ date: iso(addDays(parseIso(from), i)), updatedAt: "", ...f(i) }));
const map = (...lists: DayEntry[][]): DaysMap => Object.fromEntries(lists.flat().map((d) => [d.date, d]));
const letter = (days: DaysMap, o: { lang?: "uk" | "en"; calm?: boolean; s?: Settings; on?: Date } = {}) => {
  const s = weeklySummary(days, o.s ?? S, o.on ?? monday);
  return { ...weekLetter(s, o.lang ?? "uk", o.calm), mood: s.mood };
};
const BEFORE = "2026-12-14", WEEK = "2026-12-21";
const pushes = (lang: "uk" | "en" = "uk") => Object.entries(lang === "uk" ? uk : en).filter(([k]) => k.startsWith("push.")).flatMap(([, v]) => v);
const pushed = (text: string, lang: "uk" | "en" = "uk") => pushes(lang).filter((x) => text.includes(x)).length;

describe("numbers and the words that go with them", () => {
  it("picks the Ukrainian form", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 111, 1.5].map((n) => pluralForm(n, "uk"))).toEqual([2, 0, 1, 1, 2, 2, 2, 2, 0, 1, 2, 2, 1]);
    expect([0, 1, 2].map((n) => pluralForm(n, "en"))).toEqual([1, 0, 1]);
  });
  it("fills a text, also from a number written for people", () => {
    expect(fill("{n} {n|день|дні|днів}", { n: "4 321" }, "uk")).toBe("4 321 день");
    expect(fill("{n} {n|день|дні|днів}", { n: "4 322" }, "uk")).toBe("4 322 дні");
    expect(fill("{n} {n|day|days}", { n: "1,001" }, "en")).toBe("1,001 days");
    expect(makeT("uk")("day.answered", { n: 0, of: 1 })).toBe("0 із 1 відповіді");
    expect(makeT("uk")("day.answered", { n: 7, of: 9 })).toBe("7 із 9 відповідей");
  });
  it("bends the everyday units people type, and leaves the rest alone", () => {
    expect([1, 3, 5, 21].map((n) => unitFor(n, "чашок"))).toEqual(["чашка", "чашки", "чашок", "чашка"]);
    expect([unitFor(1, "Склянки"), unitFor(2, "glass"), unitFor(1, "мл"), unitFor(5, "лате")]).toEqual(["склянка", "glasses", "мл", "лате"]);
  });
  it("joins lists the way they are said", () => {
    expect([andList([], "uk"), andList(["вага"], "uk"), andList(["вага", "тиск", "щоденник"], "uk"), andList(["a", "b"], "en")]).toEqual(["", "вага", "вага, тиск і щоденник", "a and b"]);
    expect([countWord(1, "uk"), countWord(12, "uk")]).toEqual(["Одне", "12"]);
  });
  it("both languages have the same places to fill, and no broken braces", () => {
    const names = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join();
    const off = Object.keys(ukTexts).filter((k) => names(ukTexts[k as keyof typeof ukTexts]) !== names(enTexts[k as keyof typeof enTexts]));
    expect(off).toEqual([]);
    for (const s of [...Object.values(ukTexts), ...Object.values(enTexts), ...Object.values(uk).flat(), ...Object.values(en).flat()]) {
      expect(s.replace(/\{\w+(\|[^{}|]+){0,3}\}/g, "")).not.toMatch(/[{}|]/);
    }
    for (const k of Object.keys(uk) as (keyof typeof uk)[]) {
      const of = (l: string[]) => new Set(l.flatMap((s) => names(s).split(",")).filter(Boolean));
      for (const x of of(en[k])) expect(of(uk[k]).has(x), `${k}: ${x}`).toBe(true);
    }
  });
});

describe("the letter for the week", () => {
  it("says what the records say, in whole sentences", () => {
    const { paragraphs, alerts } = letter(map(run(BEFORE, 7, () => ({ steps: 5000 })), run(WEEK, 7, (i) => ({ steps: i === 2 ? 9000 : 6000, sleepMin: i === 1 ? 300 : 440 }))));
    const text = paragraphs.join(" ");
    expect(text).toContain("*45 000*".replace(" ", "\u00a0"));
    expect(text).toContain("29%");
    expect(text).toContain("*середу*");
    expect(text).toContain("*вівторок*");
    expect(alerts).toEqual([]);
    expect(pushed(text)).toBeGreaterThan(0);
  });

  const good = run(BEFORE, 7, () => ({ steps: 7000, sleepMin: 430, weight: 120 }));
  const less = (over: (i: number) => Partial<DayEntry> = () => ({})) => map(good, run(WEEK, 7, (i) => ({ steps: 3500, sleepMin: 330, weight: 121, ...over(i) })));
  it("pushes when there is less, in a few places at most", () => {
    const n = pushed(letter(less()).paragraphs.join(" "));
    expect(n).toBeGreaterThanOrEqual(2);
    expect(n).toBeLessThanOrEqual(3);
  });
  it("never pushes in the calm tone, with an illness, pain, warning signs or low days", () => {
    const text = (d: DaysMap, calm = false) => letter(d, { calm }).paragraphs.join(" ");
    const cases: [string, DaysMap, string | null][] = [
      ["ill", less((i) => (i >= 3 ? { ill: true } : {})), "ill"], ["signs", less((i) => (i === 5 ? { flags: ["dizzy"] } : {})), "hurt"],
      ["pain", less((i) => (i === 1 ? { pain: { foot: 7 } } : {})), "hurt"], ["low", less(() => ({ feel: 2 })), "low"],
    ];
    for (const [name, days, care] of cases) {
      expect(letter(days).mood.care, name).toBe(care);
      expect(pushed(text(days)), name).toBe(0);
    }
    expect(pushed(text(less(), true))).toBe(0);
    expect(text(less(), true)).toContain("50%");
    // One day of an illness that is over doesn't excuse the whole week; one that still lasts does.
    expect(letter(less((i) => (i === 0 ? { ill: true } : {}))).mood.care).toBeNull();
    expect(letter(less((i) => (i === 6 ? { ill: true } : {}))).mood.care).toBe("ill");
  });
  it("explains a drop by the duties before pushing", () => {
    const text = letter(less((i) => (i < 3 ? { dayType: "duty" } : {}))).paragraphs[0];
    expect(text).toContain("3 чергування");
    expect(uk["push.drop"].some((x) => text.includes(x))).toBe(false);
  });
  it("speaks about weight only as far as the goal goes", () => {
    const up = map(good, run(WEEK, 7, (i) => ({ weight: 121 + i * 0.3 })));
    const has = (s: Settings) => uk["push.weightBad"].some((x) => letter(up, { s }).paragraphs.join(" ").includes(x));
    expect(has(S)).toBe(true);
    expect(has({ ...S, weightGoal: null })).toBe(false);
    expect(has({ ...S, weightGoal: 130 })).toBe(false);
    const unweighed = map(good, run(WEEK, 7, () => ({ steps: 7000 })));
    expect(letter(unweighed).paragraphs.join(" ")).not.toContain("Вага");
  });
  it("counts the weeks a trend has been going down and says when days are missing", () => {
    expect(letter(map(run("2026-11-16", 42, (i) => ({ weight: 140 - i * 0.1 })))).paragraphs.join(" ")).toMatch(/униз уже [3-6]-й тиждень поспіль\./);
    expect(letter(map(run(WEEK, 3, () => ({ steps: 6000 })))).paragraphs[0]).toContain("Рахую за 3 дні із семи");
  });
  it("names the habit that held and the one that slipped", () => {
    const [a, b] = S.habits.map((h) => ({ ...h, enabled: true }));
    const s = { ...S, habits: [a, b] };
    const days = map(good, run(WEEK, 7, (i) => ({ steps: 7000, habitLog: [{ habitId: a.id, status: "done" }, { habitId: b.id, status: i ? "no" : "done" }] })));
    const text = letter(days, { s }).paragraphs.join(" ");
    expect(text).toContain(`«${a.title}»`);
    expect(text).toContain(`«${b.title}»: лише 1 із 7`);
  });
  it("sets the next step within reach and never above the goal", () => {
    expect([nextSteps(4000, 6000), nextSteps(5800, 6000), nextSteps(6000, 6000), nextSteps(1000, 6000)]).toEqual([4400, 6000, null, 1300]);
  });
  it("is the same letter all week and another one the next", () => {
    const days = map(run("2026-11-02", 63, () => ({ steps: 6500, sleepMin: 430 })));
    const at = (d: Date) => letter(days, { on: d }).paragraphs.join(" ");
    expect(at(new Date(2026, 11, 28, 1))).toBe(at(new Date(2027, 0, 3, 23)));
    expect(at(new Date(2026, 11, 21))).not.toBe(at(new Date(2026, 11, 28)));
  });
  it("comes out whole in both languages, whatever the week was like", async () => {
    await loadLang("en");
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const maybe = <T,>(p: number, v: T) => (rnd() < p ? v : undefined);
    for (let k = 0; k < 150; k++) {
      const gap = rnd(), base = 2000 + rnd() * 9000;
      const days = map(run("2026-11-09", 49, (i) => (rnd() < gap * 0.7 ? {} : {
        steps: maybe(0.9, Math.round(base * (0.4 + rnd()))), sleepMin: maybe(0.8, Math.round(240 + rnd() * 270)), weight: maybe(0.7, 118 + rnd() * 4 + (i - 30) * (rnd() - 0.5) * 0.2),
        restingHr: maybe(0.5, 55 + Math.round(rnd() * 25)), feel: maybe(0.6, 1 + Math.floor(rnd() * 5)), dayType: maybe(0.3, "duty" as const), ill: maybe(0.05, true),
        bp: maybe(0.4, { m1: { sys: 118 + Math.round(rnd() * 30), dia: 74 + Math.round(rnd() * 20), pulse: 70 } }), strength: maybe(0.2, [{ id: "chair", sets: 3, reps: 10 }]),
        habitLog: S.habits.slice(0, 3).map((h) => ({ habitId: h.id, status: rnd() < 0.5 ? "done" as const : "no" as const })),
      })));
      for (const lang of ["uk", "en"] as const) for (const calm of [false, true]) {
        const { paragraphs, alerts } = letter(days, { lang, calm });
        for (const p of [...paragraphs, ...alerts]) {
          expect(p).not.toMatch(/[{}|]|undefined|NaN|null|\s{2}|\.\.(?!\.)|—|\*\*/);
          expect(p.split("*").length % 2, p).toBe(1);
          expect(/[.!?]$/.test(p), p).toBe(true);
        }
        expect(pushed(paragraphs.join(" "), lang)).toBeLessThanOrEqual(calm ? 0 : 3);
      }
    }
  });
});
