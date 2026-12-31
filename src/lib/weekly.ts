/**
 * Monday letter: last week (Mon–Sun) against the week before, as facts with numbers, plus warning
 * signals, milestones, an explained weight jump and a step-goal suggestion. The words are put to
 * these facts elsewhere (lib/letter), so this stays testable.
 */
import { change, datesBetween, mean, present, record, series, streaks, sum, trendLine } from "./analytics";
import { addDays, iso, mondayOf, parseIso } from "./date";
import { isPlain } from "./habits";
import { useOf } from "./layout";
import { bpSummary } from "./stats";
import type { DaysMap, Settings } from "./types";
import { startWeight } from "./weightPath";

export type Fact =
  | { k: "steps"; avg: number; pct: number | null; total: number; n: number; best: { date: string; v: number } }
  | { k: "active"; min: number; goal: number }
  | { k: "weight"; d: number; /** Weeks in a row the trend has moved the same way, this one included. */ run: number }
  | { k: "sleep"; avg: number; ok: number; n: number; low: { date: string; v: number } }
  | { k: "pulse"; avg: number; d: number | null }
  | { k: "bp"; sys: number; dia: number }
  | { k: "goal"; met: number; of: number; goal: number }
  | { k: "strength"; n: number; /** Whether there was any in the four weeks before. */ usual: boolean }
  | { k: "habit"; title: string; n: number; of: number; good: boolean }
  | { k: "feel"; avg: number; d: number | null; n: number }
  | { k: "sig.stepsDrop"; pct: number }
  | { k: "sig.shortSleep" }
  | { k: "sig.weightUp"; d: number }
  | { k: "sig.pulse"; d: number }
  | { k: "sig.bp"; sys: number; dia: number }
  | { k: "win.stepRecord"; v: number; date: string }
  | { k: "win.streak"; n: number }
  | { k: "win.milestone"; pct: number }
  | { k: "win.who" }
  | { k: "jump"; date: string; d: number; causes: ("weekend" | "shortSleep" | "noSteps" | "spread")[] }
  | { k: "goalUp"; met: number; of: number; from: number; to: number };

/** What sets the tone of the letter besides the numbers. */
export interface WeekMood {
  /** The body had a hard week: nobody is pushed then. */
  care: "ill" | "hurt" | "low" | null;
  duty: number;
  /** Days of the week with anything written, and whether there is any earlier day to compare with. */
  written: number;
  first: boolean;
  /** Which way the weight should go: down, up, or nowhere in particular. */
  want: -1 | 0 | 1;
}

export function weeklySummary(days: DaysMap, s: Settings, today = new Date()): { monday: string; week: [string, string]; facts: Fact[]; mood: WeekMood } {
  const thisMon = mondayOf(today);
  const start = iso(addDays(thisMon, -7)), end = iso(addDays(thisMon, -1));
  const week = datesBetween(start, end), before = datesBetween(iso(addDays(thisMon, -14)), iso(addDays(thisMon, -8)));
  const all = Object.keys(days).filter((d) => d <= end).sort();
  const facts: Fact[] = [];
  const stepGoal = s.goals.find((g) => g.metric === "steps" && g.on)?.target ?? s.stepGoal ?? 7000;

  const stWeek = series(days, "steps", week), st = present(stWeek), stPrev = present(series(days, "steps", before));
  if (st.length) facts.push({ k: "steps", avg: mean(st)!, pct: change(mean(st), mean(stPrev)), total: sum(st), n: st.length, best: { date: week[stWeek.indexOf(Math.max(...st))], v: Math.max(...st) } });
  if (st.length) facts.push({ k: "goal", met: st.filter((x) => x >= stepGoal).length, of: st.length, goal: stepGoal });
  const act = sum(present(series(days, "active", week))), actGoal = s.activeWeekGoal ?? 150;
  if (present(series(days, "active", week)).length) facts.push({ k: "active", min: act, goal: actGoal });
  const wAll = series(days, "weight", all), trend = trendLine(wAll);
  const tEnd = trend[all.indexOf(end)] ?? trend[all.length - 1], tStartIdx = all.findIndex((d) => d >= start) - 1;
  const tStart = tStartIdx >= 0 ? trend[tStartIdx] : null;
  const weighed = present(series(days, "weight", week)).length > 0;
  if (weighed && tEnd != null && tStart != null) {
    // The trend at the end of each earlier week, to see how long it has been going this way.
    const ends = Array.from({ length: 13 }, (_, k) => { const d = iso(addDays(thisMon, -1 - 7 * k)); return trend[all.reduce<number>((a, x, i) => (x <= d ? i : a), -1)] ?? null; });
    const way = Math.sign(tEnd - tStart);
    let run = 1;
    while (run < 12 && ends[run] != null && ends[run + 1] != null && Math.sign(ends[run]! - ends[run + 1]!) === way && Math.abs(ends[run]! - ends[run + 1]!) >= 0.1) run++;
    facts.push({ k: "weight", d: tEnd - tStart, run });
  }
  const slWeek = series(days, "sleep", week), sl = present(slWeek);
  if (sl.length) facts.push({ k: "sleep", avg: mean(sl)!, ok: sl.filter((h) => h >= 7).length, n: sl.length, low: { date: week[slWeek.indexOf(Math.min(...sl))], v: Math.min(...sl) } });
  const hr = present(series(days, "pulse", week)), hrPrev = present(series(days, "pulse", before));
  if (hr.length) facts.push({ k: "pulse", avg: mean(hr)!, d: hrPrev.length ? mean(hr)! - mean(hrPrev)! : null });
  const bps = week.flatMap((d) => { const b = bpSummary(days[d]); return [b.morning, b.evening].filter((x) => x != null); });
  if (bps.length) facts.push({ k: "bp", sys: Math.round(mean(bps.map((b) => b.sys))!), dia: Math.round(mean(bps.map((b) => b.dia))!) });
  if (useOf(s, "strength") !== "off") {
    const count = (ds: string[]) => ds.filter((d) => days[d]?.strength?.length).length;
    const n = count(week), usual = count(datesBetween(iso(addDays(thisMon, -35)), iso(addDays(thisMon, -8)))) > 0;
    if (n || usual) facts.push({ k: "strength", n, usual });
  }
  // The habit that held best and the one that slipped most, among those answered on most days.
  const held = s.habits.filter((h) => h.enabled && !h.gone && !isPlain(h) && (h.measure?.type ?? "status") === "status").map((h) => {
    const marks = week.map((d) => days[d]?.habitLog?.find((m) => m.habitId === h.id)?.status).filter((x) => x && x !== "rest");
    return { title: h.title, n: marks.filter((x) => x === "done" || x === "min").length, of: marks.length };
  }).filter((h) => h.of >= 4).sort((a, b) => b.n / b.of - a.n / a.of);
  const top = held[0], last = held[held.length - 1];
  if (top && top.n / top.of >= 0.85) facts.push({ k: "habit", ...top, good: true });
  if (last && last.n / last.of <= 0.4) facts.push({ k: "habit", ...last, good: false });
  const fl = present(series(days, "feel", week)), flPrev = present(series(days, "feel", before));
  if (fl.length >= 3) facts.push({ k: "feel", avg: mean(fl)!, d: flPrev.length >= 3 ? mean(fl)! - mean(flPrev)! : null, n: fl.length });

  // Signals
  const base = present(series(days, "steps", datesBetween(iso(addDays(thisMon, -35)), iso(addDays(thisMon, -8)))));
  const drop = change(mean(st), mean(base));
  if (drop != null && drop <= -20 && st.length >= 4) facts.push({ k: "sig.stepsDrop", pct: drop });
  const sleepRun = streaks(week, series(days, "sleep", week), (h) => h < 6, end);
  if (sleepRun.longest.length >= 3) facts.push({ k: "sig.shortSleep" });
  if (weighed && tEnd != null && tStart != null && tEnd - tStart >= 1) facts.push({ k: "sig.weightUp", d: tEnd - tStart });
  const hrAll = series(days, "pulse", all), hrBase = mean(present(hrAll.slice(-32, -2)));
  const last2 = hrAll.slice(-2);
  if (hrBase != null && last2.length === 2 && last2.every((x) => x != null && x >= hrBase + 7)) facts.push({ k: "sig.pulse", d: last2[1]! - hrBase });
  const bpFact = facts.find((f) => f.k === "bp") as Extract<Fact, { k: "bp" }> | undefined;
  if (bpFact && (bpFact.sys >= 135 || bpFact.dia >= 85)) facts.push({ k: "sig.bp", sys: bpFact.sys, dia: bpFact.dia });

  // Milestones
  const stAll = series(days, "steps", all);
  const rec = record(all, stAll);
  if (rec && rec.date >= start) facts.push({ k: "win.stepRecord", v: rec.v, date: rec.date });
  const streak = streaks(all, stAll, (x) => x >= stepGoal, iso(today));
  if (streak.longest.end != null && streak.longest.end >= start && streak.longest.length >= 5) facts.push({ k: "win.streak", n: streak.longest.length });
  const first = startWeight(s, days);
  if (first && tStart != null && tEnd != null) {
    const crossed = [10, 5, 3].find((m) => (first - tEnd) / first >= m / 100 && (first - tStart) / first < m / 100);
    if (crossed) facts.push({ k: "win.milestone", pct: crossed });
  }
  if (act >= 150) {
    const earlier = Array.from({ length: 8 }, (_, k) => sum(present(series(days, "active", datesBetween(iso(addDays(thisMon, -14 - 7 * k)), iso(addDays(thisMon, -8 - 7 * k)))))));
    if (earlier.every((m) => m < 150)) facts.push({ k: "win.who" });
  }

  // A weight jump: a morning at least 1 kg above the trend, with possible causes from the data.
  week.forEach((d) => {
    const i = all.indexOf(d);
    const w = wAll[i], tr = i > 0 ? trend[i - 1] : null;
    if (w == null || tr == null || w - tr < 1) return;
    const prev = iso(addDays(parseIso(d), -1));
    const causes: ("weekend" | "shortSleep" | "noSteps" | "spread")[] = [];
    if ([0, 1].includes(parseIso(d).getDay())) causes.push("weekend");
    if ((days[d]?.sleepMin ?? 999) < 390) causes.push("shortSleep");
    if (days[prev]?.steps != null && days[prev]!.steps! < 3000) causes.push("noSteps");
    if (!causes.length) causes.push("spread");
    if (!facts.some((f) => f.k === "jump")) facts.push({ k: "jump", date: d, d: w - tr, causes });
  });

  // Step goal met on 80%+ of the last 14 days: suggest +500.
  const two = series(days, "steps", datesBetween(iso(addDays(thisMon, -14)), end));
  const met = present(two).filter((x) => x >= stepGoal).length;
  if (present(two).length >= 10 && met / 14 >= 0.8) facts.push({ k: "goalUp", met, of: 14, from: stepGoal, to: stepGoal + 500 });

  const ill = week.filter((d) => days[d]?.ill).length, feel = facts.find((f) => f.k === "feel");
  const hurt = week.some((d) => days[d]?.flags?.length || Object.values(days[d]?.pain ?? {}).some((x) => (x ?? 0) >= 6)) || facts.some((f) => f.k === "sig.pulse");
  const toGoal = s.weightGoal && tEnd != null ? s.weightGoal - tEnd : 0;
  const mood: WeekMood = {
    care: ill >= 2 || days[end]?.ill ? "ill" : hurt ? "hurt" : feel?.k === "feel" && feel.avg <= 2 ? "low" : null,
    duty: week.filter((d) => days[d]?.dayType === "duty").length,
    written: week.filter((d) => days[d] && !days[d]!.deleted).length,
    first: !all.some((d) => d < start && !days[d]?.deleted),
    want: toGoal < -1 ? -1 : toGoal > 1 ? 1 : 0,
  };
  return { monday: iso(thisMon), week: [start, end], facts, mood };
}
