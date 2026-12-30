import { describe, expect, it } from "vitest";
import { applyForm, carriedOver, fromFormState, missingHabits, missingRequired, storedForm, takeStored, toFormState } from "./dayForm";
import { DEFAULT_HABITS } from "./habits";
import type { DayEntry, Habit } from "./types";

const now = new Date("2026-11-10T08:00:00Z");

describe("day form conversion", () => {
  it("returns null for an empty form", () => {
    expect(fromFormState("2026-11-10", toFormState(undefined, "light"), now)).toBeNull();
  });

  it("parses comma decimals, defaults sets and clamps pain", () => {
    const f = toFormState(undefined, "light");
    f.weight = "136,2";
    f.weightChoice = "yes";
    f.ex.chair = { sets: "", reps: "15", kg: "" };
    f.ex.bridge = { sets: "2", reps: "", kg: "5" }; // no reps → skipped
    f.custom = [{ key: 1, name: " Планка ", sets: "1", reps: "3", kg: "" }, { key: 2, name: "", sets: "1", reps: "5", kg: "" }];
    f.pain.back = "14";
    f.painOn = true;
    f.flags = ["foot", "chest"];
    const d = fromFormState("2026-11-10", f, now)!;
    expect(d.weight).toBe(136.2);
    expect(d.weightCond).toBe("morning");
    expect(d.strength).toEqual([{ id: "chair", sets: 1, reps: 15 }, { name: "Планка", sets: 1, reps: 3 }]);
    expect(d.pain).toEqual({ back: 10 });
    expect(d.flags).toEqual(["chest", "foot"]);
    expect(d.updatedAt).toBe(now.toISOString());
  });

  it("does not save a weight that was only prefilled", () => {
    const f = toFormState(undefined, "light", 130.5);
    expect(f.weight).toBe("130.5");
    expect(f.weightChoice).toBe("pending");
    expect(missingRequired(f)).toEqual(["weight", "feeling", "energy", "dayType", "partner"]);
    expect(missingRequired(f, false, false)).toContain("diary");
    f.steps = "100";
    expect(fromFormState("2026-11-11", f, now)?.weight).toBeUndefined();
    f.weightChoice = "yes";
    f.feel = "4";
    f.positive = " прогулявся ";
    f.energyAm = "3"; f.energyPm = "4"; f.dayType = "normal"; f.partnerHere = "no";
    expect(missingRequired(f)).toEqual([]);
    const saved = fromFormState("2026-11-11", f, now)!;
    expect(saved.weight).toBe(130.5);
    expect(saved.feel).toBe(4);
    expect(saved.positive).toBe("прогулявся");
    f.weightChoice = "no";
    const skipped = fromFormState("2026-11-11", f, now)!;
    expect(skipped.weight).toBeUndefined();
    expect(skipped.noWeight).toBe(true);
    expect(toFormState(skipped, "light", 130.5).weightChoice).toBe("no");
  });

  it("round-trips an entry", () => {
    const entry: DayEntry = {
      date: "2026-11-11", updatedAt: now.toISOString(), weight: 135.5, weightCond: "other", steps: 8000,
      walkMin: 30, walkIntensity: "moderate", cardioMin: 20, cardioWhat: "басейн",
      strength: [{ id: "press", sets: 2, reps: 12, kg: 7.5 }, { name: "Планка", sets: 1, reps: 3 }],
      bp: { m1: { sys: 130, dia: 85, pulse: 70 } }, pain: { foot: 3 }, flags: ["dizzy"], note: "добре", painOn: true,
      ill: true, temps: [{ time: "08:10", value: 37.2 }, { time: "19:40", value: 37.8 }],
      sickBps: [{ time: "08:15", sys: 128, dia: 80, pulse: null }, { time: "19:45", sys: 135, dia: 88, pulse: 92 }], symptoms: ["cough", "weak"], symptomsOther: "печуть очі",
    };
    expect(fromFormState(entry.date, toFormState(entry, "light"), now)).toEqual(entry);
  });
});

describe("habits and context in the day form", () => {
  const habits = DEFAULT_HABITS.slice(0, 2);
  const labels = { walk: "ходьба", strength: "силова", min: "хв", auto: "авто" };
  it("saves marks, context and keeps fields the form does not edit", () => {
    const keep: DayEntry = { date: "2026-11-11", updatedAt: "x", bpEpisodes: [{ time: "03:10", sys: 150, dia: 95, pulse: 110 }], habitLog: [{ habitId: "old", status: "done" }] };
    const f = toFormState(keep, "light", null, habits);
    f.habits.eat_before_pc = { status: "no", detail: "", reason: " пізно прийшов ", extra: { what: "інше", atPc: "" }, value: "" };
    f.painOn = true; f.dayType = "duty"; f.partnerHere = "no"; f.nightEpisode = "yes"; f.episodeNote = "о третій"; f.energyAm = "2"; f.energyPm = "9";
    const d = fromFormState("2026-11-11", f, now, { habits, keep, labels })!;
    expect(d.habitLog).toEqual([{ habitId: "eat_before_pc", status: "no", reasonIfNo: "пізно прийшов", extra: { what: "інше" } }, { habitId: "old", status: "done" }]);
    expect(d).toMatchObject({ dayType: "duty", partnerHere: false, nightEpisode: true, episodeNote: "о третій", energyAm: 2, bpEpisodes: keep.bpEpisodes });
    expect(d.energyPm).toBeUndefined();
    expect(toFormState(d, "light", null, habits).habits.eat_before_pc.reason).toBe("пізно прийшов");
  });
  it("marks the movement habit from a logged walk without asking", () => {
    const f = toFormState(undefined, "light", null, habits);
    f.walk = "20";
    const d = fromFormState("2026-11-11", f, now, { habits, labels })!;
    expect(d.habitLog).toEqual([{ habitId: "move_before_pc", status: "done", detail: "ходьба 20 хв (авто)" }]);
    f.habits.move_before_pc.status = "min";
    expect(fromFormState("2026-11-11", f, now, { habits, labels })!.habitLog![0]).toEqual({ habitId: "move_before_pc", status: "min" });
  });
});

describe("saving the form never erases pulled data", () => {
  it("keeps sleep always and watch metrics when they come from the watch", () => {
    const keep: DayEntry = { date: "2026-11-12", updatedAt: "x", steps: 8000, walkMin: 25, walkIntensity: "light", sleepMin: 410, restingHr: 60, weight: 130.2, weightCond: "morning" };
    const f = toFormState({ ...keep, steps: 100 }, "light");
    f.feel = "3";
    const d = fromFormState("2026-11-12", f, now, { keep, watch: ["steps", "exercise", "weight"] })!;
    expect(d).toMatchObject({ steps: 8000, walkMin: 25, sleepMin: 410, restingHr: 60, weight: 130.2, feel: 3 });
    const manual = fromFormState("2026-11-12", f, now, { keep })!;
    expect(manual.steps).toBe(100);
    expect(manual.sleepMin).toBe(410);
  });
  it("treats a watch weight as answered", () => {
    const f = toFormState(undefined, "light");
    expect(missingRequired(f, true)).toEqual(["feeling", "energy", "dayType", "partner"]);
  });
});

describe("illness and pain blocks", () => {
  const day = (date: string, x: Partial<DayEntry> = {}): DayEntry => ({ date, updatedAt: "x", ...x });
  it("carry over to the next days until switched off", () => {
    const days = { "2026-12-10": day("2026-12-10", { ill: true, painOn: true }), "2026-12-11": day("2026-12-11", { steps: 5000 }) };
    expect(carriedOver(days, "2026-12-12")).toEqual({ ill: true, painOn: true });
    const off = { ...days, "2026-12-12": day("2026-12-12", { ill: false, painOn: false }) };
    expect(carriedOver(off, "2026-12-13")).toEqual({ ill: false, painOn: false });
    // Only a week back.
    expect(carriedOver(days, "2026-12-18")).toEqual({ ill: false, painOn: false });
  });
  it("count an older evening with pain written in as the pain block being on", () => {
    expect(carriedOver({ "2026-12-11": day("2026-12-11", { feel: 3, pain: { foot: 4 } }) }, "2026-12-12").painOn).toBe(true);
    expect(carriedOver({ "2026-12-11": day("2026-12-11", { feel: 3 }), "2026-12-10": day("2026-12-10", { pain: { foot: 4 } }) }, "2026-12-12").painOn).toBe(false);
  });
  it("store the switch-off so it stops carrying over, and drop the block's details", () => {
    const f = toFormState(undefined, "light", null, [], { ill: true, painOn: true });
    expect(f.ill && f.painOn).toBe(true);
    f.ill = false; f.painOn = false; f.tempNew.value = "38"; f.temps = [{ value: "37.5", time: "08:00" }]; f.pain.foot = "5";
    const d = fromFormState("2026-12-12", f, now)!;
    expect(d).toMatchObject({ ill: false, painOn: false });
    expect(d.temps).toBeUndefined();
    expect(d.pain).toBeUndefined();
    // Never ticked: nothing stored.
    const plain = toFormState(undefined, "light");
    plain.feel = "4";
    const p = fromFormState("2026-12-12", plain, now)!;
    expect("ill" in p || "painOn" in p).toBe(false);
  });
  it("keep a temperature within reason, to one decimal", () => {
    const f = toFormState(undefined, "light");
    f.ill = true; f.tempNew = { value: "37,84", time: "08:00" };
    expect(fromFormState("2026-12-12", f, now)!.temps).toEqual([{ time: "08:00", value: 37.8 }]);
    f.tempNew.value = "3.7";
    expect(fromFormState("2026-12-12", f, now)!.temps).toBeUndefined();
  });
  it("keep every reading of the day in time order, the one being typed included", () => {
    const f = toFormState(undefined, "light");
    f.ill = true;
    f.temps = [{ value: "37.9", time: "14:00" }, { value: "38.4", time: "" }];
    f.tempNew = { value: "37.2", time: "07:30" };
    f.sickBps = [{ sys: "140", dia: "90", pulse: "", time: "21:00" }];
    f.bpNew = { sys: "", dia: "", pulse: "96", time: "09:00" };
    const d = fromFormState("2026-12-12", f, now)!;
    expect(d.temps).toEqual([{ time: "07:30", value: 37.2 }, { time: "14:00", value: 37.9 }, { time: "", value: 38.4 }]);
    expect(d.sickBps).toEqual([{ time: "09:00", sys: null, dia: null, pulse: 96 }, { time: "21:00", sys: 140, dia: 90, pulse: null }]);
    const back = toFormState(d, "light");
    expect(back.temps.map((r) => r.value)).toEqual(["37.2", "37.9", "38.4"]);
    expect(back.tempNew).toEqual({ value: "", time: "" });
  });
  it("turn the single reading of an older entry into the first of the list", () => {
    const old = day("2026-12-12", { ill: true, temp: 37.8, tempTime: "19:40", sickBp: { time: "19:45", sys: 135, dia: 88, pulse: 92 } });
    const f = toFormState(old, "light");
    expect(f.temps).toEqual([{ value: "37.8", time: "19:40" }]);
    expect(f.sickBps).toEqual([{ sys: "135", dia: "88", pulse: "92", time: "19:45" }]);
    const d = fromFormState(old.date, f, now)!;
    expect(d).toMatchObject({ temps: [{ time: "19:40", value: 37.8 }], sickBps: [{ time: "19:45", sys: 135, dia: 88, pulse: 92 }] });
    expect("temp" in d || "tempTime" in d || "sickBp" in d).toBe(false);
  });
  it("ask a night episode under palpitations", () => {
    const f = toFormState(day("2026-12-12", { nightEpisode: true, episodeNote: "о 3:00" }), "light");
    expect(f.painOn).toBe(true);
    expect(f.flags).toContain("palp");
  });
});

describe("saving the form keeps what it doesn't show", () => {
  it("carries every watch value over, also ones the form has never heard of", () => {
    const keep = { date: "2026-11-10", updatedAt: "x", steps: 7000, walkMin: 30, walkIntensity: "moderate", cardioMin: 20, cardioWhat: "басейн", sleepMin: 400, sleepStart: "23:00", sleepEnd: "06:00",
      napMin: 25, restingHr: 61, activeKcal: 510, activeMin: 77, distanceKm: 5.4, bpEpisodes: [{ time: "03:00", sys: 150, dia: 90, pulse: 100 }], futureField: 5 } as unknown as DayEntry;
    const f = toFormState(keep, "light");
    f.note = "вечір";
    const out = fromFormState("2026-11-10", f, now, { keep, watch: ["steps", "exercise", "sleep"] });
    expect(out).toEqual({ ...keep, note: "вечір", updatedAt: now.toISOString() });
  });
});

describe("an open form and other hands on the same day", () => {
  const day = (extra: Partial<DayEntry> = {}): DayEntry => ({ date: "2026-12-28", updatedAt: "x", steps: 3000, ...extra });
  const labels = { walk: "ходьба", strength: "силова", min: "хв", auto: "авто" };
  const move: Habit = { id: "m", title: "Рух", minVersion: "", enabled: true, remind: null, autoFrom: "movement" };
  it("writes only what was changed on it", () => {
    const base = storedForm(day(), 90, []);
    const stored = day({ steps: 6200, energyPm: 3, note: "with the watch" });
    expect(applyForm(stored, base, { ...base, feel: "4" }, {})).toEqual({ ...stored, feel: 4 });
    expect(applyForm(stored, base, base, {})).toBe(stored);
    // Taking one's own answer back removes it, and only it.
    const full = storedForm(day({ feel: 4 }), 90, []);
    expect(applyForm(day({ feel: 4, note: "n" }), full, { ...full, feel: "" }, {})).toEqual(day({ note: "n" }));
  });
  it("an illness carried over from yesterday is written with the first answer", () => {
    const base = storedForm(undefined, 90, []), form = toFormState(undefined, "light", 90, [], { ill: true, painOn: false });
    expect(applyForm({ date: "2026-12-28", updatedAt: "" }, base, { ...form, feel: "2" }, {})).toMatchObject({ ill: true, feel: 2 });
  });
  it("movement marks its habit once and never over a mark from elsewhere", () => {
    const stored = day({ walkMin: 20 }), base = storedForm(stored, 90, [move]), form = { ...base, feel: "3" };
    expect(applyForm(stored, base, form, { habits: [move], labels })?.habitLog?.[0]).toMatchObject({ habitId: "m", status: "done" });
    const rest = day({ walkMin: 20, habitLog: [{ habitId: "m", status: "rest" }] });
    expect(applyForm(rest, base, form, { habits: [move], labels })?.habitLog).toEqual(rest.habitLog);
  });
  it("takes in what came meanwhile, except where the person has just answered", () => {
    const was = storedForm(day(), 90, []), is = storedForm(day({ steps: 6200, feel: 5, energyAm: 2, pain: { foot: 3 } }), 90, []);
    const form = { ...was, feel: "2" };
    const got = takeStored(was, is, was, form, was, was);
    expect(got.form).toMatchObject({ feel: "2", energyAm: "2", steps: "6200", pain: { foot: "3", back: "", shoulder: "" } });
    expect(got.base).toMatchObject({ feel: "", energyAm: "2" });
    // The form's own answer comes back from the storage tidied up: what is being typed stays.
    const typed = { ...was, note: "Good " }, stored = storedForm(day({ note: "Good" }), 90, []);
    expect(takeStored(was, stored, typed, typed, stored, was).form).toBe(typed);
  });
  it("counts a habit as answered by its value or by the movement", () => {
    const glass: Habit = { id: "g", title: "Вода", minVersion: "", enabled: true, remind: null, measure: { type: "yesno" } };
    const f = storedForm(day(), 90, [move, glass]);
    expect(missingHabits(f, [move, glass]).map((h) => h.id)).toEqual(["m", "g"]);
    expect(missingHabits({ ...f, walk: "15", habits: { ...f.habits, g: { ...f.habits.g, value: "no" } } }, [move, glass])).toEqual([]);
  });
});
