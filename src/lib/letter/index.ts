import { fill } from "../../i18n";
import { ddmm, parseIso } from "../date";
import { fmt, fmtInt, fmtKg, hmin } from "../format";
import type { Lang } from "../types";
import type { Fact, WeekMood } from "../weekly";
import { en } from "./en";
import { type LetterKey, uk } from "./uk";

/** Below this a difference in per cent is "about the same". */
const SAME = 3;
/** A letter pushes in a few places, not after every sentence. */
const PUSHES = 3;

export interface Letter { paragraphs: string[]; alerts: string[] }
type Of<K extends Fact["k"]> = Extract<Fact, { k: K }>;

/** The same phrase for the same week on every device, and another one the week after. */
function pick(list: string[], key: string, monday: string): string {
  const week = Math.round(parseIso(monday).getTime() / 604_800_000);
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) % 997;
  return list[(week + h) % list.length];
}

/** A step goal for the new week: a tenth more than now, but not above the goal itself; null when the goal is already met. */
export function nextSteps(avg: number, goal: number): number | null {
  if (avg >= goal) return null;
  return Math.min(goal, Math.ceil(Math.max(avg * 1.1, avg + 300) / 100) * 100);
}

/**
 * The week as a letter, put together by rules from the facts: what the records say and, unless the
 * calm tone is chosen, a push where it is due. Nobody is pushed in a week with an illness, pain,
 * warning signs or low days. Warnings are kept apart: they are shown as lines of their own.
 */
export function weekLetter({ monday, facts, mood }: { monday: string; facts: Fact[]; mood: WeekMood }, lang: Lang, calm = false): Letter {
  const words = lang === "uk" ? uk : en;
  const say = (k: LetterKey, vars: Record<string, string | number> = {}) => fill(pick(words[k], k, monday), vars, lang);
  const wd = (d: string) => words.days[(parseIso(d).getDay() + 6) % 7];
  const get = <K extends Fact["k"]>(k: K) => facts.find((f) => f.k === k) as Of<K> | undefined;
  const { care, duty, want } = mood;

  const few = mood.written < 3;
  let left = calm || care || few ? 0 : PUSHES;
  const push = (k: LetterKey | null): string[] => (k && left > 0 ? (left--, [say(k)]) : []);

  const steps = get("steps"), goal = get("goal"), active = get("active"), sleep = get("sleep"), weight = get("weight");
  const pct = steps?.pct ?? null, over = !!steps && !!goal && steps.avg >= goal.goal;
  const way = pct == null ? 0 : pct >= SAME ? 1 : pct <= -SAME ? -1 : 0;
  const slept = sleep && (sleep.avg >= 7 && sleep.ok / sleep.n >= 0.6 ? 1 : sleep.avg < 6.5 ? -1 : 0);
  const kgWay = weight && (Math.abs(weight.d) < 0.1 ? 0 : Math.sign(weight.d));

  // How the week went as a whole.
  const score = way + (goal ? (goal.met / goal.of >= 0.7 ? 1 : goal.met / goal.of <= 0.15 ? -1 : 0) : 0) + (slept ?? 0) + (want && kgWay ? want * kgWay : 0) + (active && active.min >= active.goal ? 1 : 0);
  const opening = say(few ? "open.few" : care ? `open.${care}` : mood.first ? "open.first" : score >= 3 ? "open.great" : score > -1 ? "open.good" : way < 0 ? "open.weak" : "open.slack");

  const move: string[] = [];
  if (steps) {
    move.push(say(pct == null ? "steps.first" : way > 0 ? "steps.up" : way < 0 ? "steps.down" : "steps.same", { v: fmtInt(steps.total, lang), avg: fmtInt(steps.avg, lang), p: fmt(Math.abs(pct ?? 0), lang, 0) }));
    if (steps.n < 7) move.push(say("steps.part", { n: steps.n }));
    // With a hard week or two days of data a goal is worth a word only when it was met.
    if (goal && (!(care || few) || goal.met / goal.of >= 0.5)) move.push(say(goal.met === 0 ? "goal.none" : goal.met === goal.of && goal.of === 7 ? "goal.all" : "goal.some", { g: fmtInt(goal.goal, lang), n: goal.met, of: goal.of }));
    if (!care && !few && steps.best.v > steps.avg * 1.05) move.push(say("best", { day: wd(steps.best.date), v: fmtInt(steps.best.v, lang) }));
  }
  if (active) move.push(say(active.min >= active.goal ? "active.done" : "active.left", { v: fmtInt(active.min, lang), g: active.goal, left: fmtInt(Math.max(0, active.goal - active.min), lang) }));
  if (steps && pct != null) {
    const dutyWeek = way < 0 && !over && duty >= 3;
    if (dutyWeek) move.push(say("duty", { n: duty }));
    move.push(...push(way > 0 ? "push.up" : over ? (way < 0 ? "push.downOver" : "push.over") : dutyWeek ? "push.duty" : pct <= -25 ? "push.drop" : way < 0 ? "push.down" : goal?.met === 0 ? "push.none" : "push.same"));
  }

  const night: string[] = [];
  if (sleep) {
    night.push(say(slept! > 0 ? "sleep.good" : slept! < 0 ? (sleep.ok ? "sleep.bad" : "sleep.none") : "sleep.mid", { v: hmin(sleep.avg * 60), ok: sleep.ok, n: sleep.n }));
    if (sleep.n > 1 && sleep.low.v < 7 && sleep.low.v < sleep.avg - 0.5) night.push(say("sleep.low", { day: wd(sleep.low.date), v: hmin(sleep.low.v * 60) }));
    if (slept! < 0) night.push(...push(duty >= 2 ? "push.sleepDuty" : "push.sleep"));
  }

  const kg: string[] = [];
  if (weight) {
    const run = weight.run >= 3 ? say(weight.d > 0 ? "run.up" : "run.down", { n: weight.run }) : "";
    kg.push(say(kgWay! > 0 ? "weight.up" : kgWay! < 0 ? "weight.down" : "weight.same", { d: fmt(Math.abs(weight.d), lang), run }));
    if (want < 0 && weight.d <= -1.5) kg.push(say("weight.fast"));
    else if (want) kg.push(...push(kgWay === want ? "push.weightGood" : want > 0 ? null : kgWay === 0 ? "push.weightSame" : weight.d >= 0.3 || weight.run >= 3 ? "push.weightBad" : null));
  }
  const jump = get("jump");
  if (jump) kg.push(say("jump", { day: wd(jump.date), d: fmt(jump.d, lang), why: jump.causes.map((c) => say(`why.${c}`)).join("; ") }));

  const deeds: string[] = [], strength = get("strength");
  if (strength && (strength.n || !(care || few))) {
    deeds.push(say(strength.n > 1 ? "strength.n" : strength.n ? "strength.one" : "strength.none", { n: strength.n }));
    deeds.push(...push(strength.n >= 2 ? "push.strengthGood" : strength.n ? "push.strengthOne" : "push.strengthNone"));
  }
  for (const h of facts.filter((f) => f.k === "habit")) {
    if (!h.good && (care || few)) continue;
    deeds.push(say(h.good ? "habit.good" : h.n ? "habit.bad" : "habit.none", { h: h.title, n: h.n, of: h.of }));
    if (!h.good) deeds.push(...push("push.habitBad"));
  }

  const body: string[] = [], feel = get("feel"), pulse = get("pulse"), bp = get("bp");
  if (feel) body.push(say(feel.d != null && feel.d >= 0.4 ? "feel.up" : feel.d != null && feel.d <= -0.4 ? "feel.down" : "feel", { v: fmt(feel.avg, lang, Number.isInteger(Math.round(feel.avg * 10) / 10) ? 0 : 1) }));
  if (pulse) body.push(say("pulse", { v: fmtInt(pulse.avg, lang), d: pulse.d == null ? "" : say(Math.abs(pulse.d) < 1 ? "pulse.same" : pulse.d > 0 ? "pulse.up" : "pulse.down", { n: fmtInt(Math.abs(pulse.d), lang) }) }));
  if (bp) body.push(say("bp", { s: bp.sys, d: bp.dia }));

  const wins: string[] = [], rec = get("win.stepRecord"), streak = get("win.streak"), mark = get("win.milestone");
  if (rec) wins.push(say("win.stepRecord", { v: fmtInt(rec.v, lang), d: ddmm(rec.date) }));
  if (streak) wins.push(say("win.streak", { n: streak.n }));
  if (mark) wins.push(say("win.milestone", { p: mark.pct }));
  if (get("win.who")) wins.push(say("win.who"));

  const to = steps && goal && !few ? nextSteps(steps.avg, goal.goal) : null;
  const next = few ? say("next.few") : care ? say(`next.${care}`) : to && steps ? say("next.more", { to: fmtInt(to, lang), m: Math.max(5, Math.round((to - steps.avg) / 500) * 5) }) : say("next.keep");

  const alerts: string[] = [], drop = get("sig.stepsDrop"), up = get("sig.weightUp"), hr = get("sig.pulse"), high = get("sig.bp");
  if (drop && care !== "ill") alerts.push(say("sig.stepsDrop", { p: fmt(Math.abs(drop.pct), lang, 0) }));
  if (get("sig.shortSleep")) alerts.push(say("sig.shortSleep"));
  if (up) alerts.push(say("sig.weightUp", { d: fmtKg(up.d, lang, 2) }));
  if (hr) alerts.push(say("sig.pulse", { d: fmtInt(hr.d, lang) }));
  if (high) alerts.push(say("sig.bp", { s: high.sys, d: high.dia }));

  return { paragraphs: [[opening, ...move], night, kg, deeds, body, wins, [next]].filter((p) => p.length).map((p) => p.join(" ")), alerts };
}
