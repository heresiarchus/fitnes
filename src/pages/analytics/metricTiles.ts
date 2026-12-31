import type { MessageKey, TFn } from "../../i18n";
import { bpClass, bpWeek, dropSignal, forecast, mean, median, present, series, sleepView, slope, streaks, sum, type Vals, weightView } from "../../lib/analytics";
import { iso, parseIso } from "../../lib/date";
import { fmt, fmtInt, fmtKg } from "../../lib/format";
import { type Period, period } from "../../lib/periods";
import { bpSummary } from "../../lib/stats";
import type { DaysMap, Settings } from "../../lib/types";
import { startWeight } from "../../lib/weightPath";
import type { PageId } from "./metrics";

export interface TileText { label: string; value: string; sub?: string; tone?: "good" | "bad" }

interface What {
  t: TFn; lang: "uk" | "en"; days: DaysMap; settings: Settings; pid: PageId; p: Period;
  /** How many periods back from the current one. */
  offset: number;
  /** The metric's values on the days of the period. */
  v: Vals;
  goal: number | null;
  num: (x: number | null | undefined) => string;
  unit: string;
}

/** The small cards under a metric's chart: what each metric has to say about the period, and since the start. */
export function metricTiles({ t, lang, days, settings, pid, p, offset, v, goal, num, unit }: What): TileText[] {
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const xs = present(v);
  const out: TileText[] = [];
  const longDates = Object.keys(days).sort();
  if (pid === "steps") {
    const goalV = goal ?? 7000;
    const met = xs.filter((x) => x >= goalV).length;
    out.push({ label: t("an.t.median"), value: num(median(xs)), sub: `${t("an.t.total")}: ${fmtInt(sum(xs), lang)}` });
    out.push({ label: t("an.t.goalDays", { g: fmtInt(goalV, lang) }), value: xs.length ? `${met} / ${xs.length}` : "—", sub: xs.length ? `${Math.round((met / xs.length) * 100)}%` : undefined });
    const all = series(days, "steps", longDates);
    const sg = streaks(longDates, all, (x) => x >= goalV), s7 = streaks(longDates, all, (x) => x >= 7000);
    out.push({ label: t("an.t.streakGoal"), value: t("an.t.days", { n: sg.current }), sub: t("an.t.longest", { n: sg.longest.length }) });
    out.push({ label: t("an.t.streak7k"), value: t("an.t.days", { n: s7.current }), sub: t("an.t.longest", { n: s7.longest.length }) });
    const sl = slope(v);
    if (sl && sl.n >= 14) out.push({ label: t("an.t.trend"), value: `${sl.perDay > 0 ? "+" : "−"}${fmtInt(Math.abs(sl.perDay * 7), lang)}`, sub: t("an.t.perWeek"), tone: sl.perDay > 0 ? "good" : "bad" });
    const drop = dropSignal(series(days, "steps", longDates.slice(-35)));
    if (drop && offset === 0) out.push({ label: t("an.t.drop"), value: `${fmt(drop.pct, lang, 0)}%`, sub: t("an.t.dropV"), tone: "bad" });
  } else if (pid === "active") {
    const wk = period("week", 0).dates, wsum = sum(present(series(days, "active", wk)));
    const wGoal = settings.activeWeekGoal ?? 150;
    out.push({ label: t("an.t.week"), value: `${fmtInt(wsum, lang)} / ${wGoal} ${unit}`, sub: t("an.t.who"), tone: wsum >= wGoal ? "good" : undefined });
    if (goal) { const met = xs.filter((x) => x >= goal).length; out.push({ label: t("an.t.dayGoal", { g: goal }), value: xs.length ? `${met} / ${xs.length}` : "—" }); }
    out.push({ label: t("an.t.median"), value: `${num(median(xs))} ${unit}`, sub: `${t("an.t.total")}: ${fmtInt(sum(xs), lang)} ${unit}` });
  } else if (pid === "weight") {
    const allW = series(days, "weight", longDates);
    const w = weightView(allW);
    const z = w.kgWeek28 == null ? null : w.kgWeek28 > 0.05 ? "gain" : w.kgWeek28 > -0.5 ? "slow" : w.kgWeek28 >= -1 ? "good" : "fast";
    if (w.kgWeek14 != null || w.kgWeek28 != null) out.push({ label: t("an.t.pace"), value: `${fmt(w.kgWeek28 ?? w.kgWeek14, lang, 2)} ${t("an.u.kgWeek")}`, sub: z ? t(`an.zone.${z}` as MessageKey) : undefined, tone: z === "good" ? "good" : z === "gain" ? "bad" : undefined });
    const trend = present(w.trend), cur = trend.at(-1), start = startWeight(settings, days), max = Math.max(...present(allW));
    if (cur != null && start != null) {
      const lostPct = ((start - cur) / start) * 100;
      const reached = [3, 5, 10].filter((m) => lostPct >= m);
      out.push({ label: t("an.t.lost"), value: `${fmtKg(start - cur, lang)} ${unit}`, sub: `${fmt(lostPct, lang, 1)}% · ${t("an.t.fromMax")} ${fmtKg(max - cur, lang)}`, tone: lostPct > 0 ? "good" : undefined });
      out.push({ label: t("an.t.milestones"), value: [3, 5, 10].map((m) => (reached.includes(m) ? `✓−${m}%` : `−${m}%`)).join("  "), sub: reached.length < 3 ? t("an.t.nextMilestone", { kg: fmtKg(start * (1 - [3, 5, 10].find((m) => !reached.includes(m))! / 100), lang) }) : undefined });
    }
    if (settings.weightGoal) {
      const f = forecast(allW, settings.weightGoal);
      const d = (x: string) => parseIso(x).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" });
      out.push({ label: t("an.t.forecast"), value: f ? d(f.date) : "—", sub: f ? t("an.t.between", { a: d(f.early), b: d(f.late) }) : t("an.t.noForecast") });
    }
    if (w.plateau) out.push({ label: t("an.t.plateau"), value: "≈", sub: t("an.t.plateauV"), tone: "bad" });
  } else if (pid === "sleep") {
    const ok = xs.filter((x) => x >= 7).length;
    out.push({ label: t("an.t.sleep7"), value: xs.length ? `${ok} / ${xs.length}` : "—", sub: xs.length ? `${Math.round((ok / xs.length) * 100)}%` : undefined, tone: xs.length && ok / xs.length >= 0.7 ? "good" : undefined });
    const s = sleepView(days, p.dates);
    if (s.bedSd != null) {
      const lvl = s.bedSd <= 30 ? "good" : s.bedSd <= 60 ? "ok" : "bad";
      out.push({ label: t("an.t.regular"), value: t(`an.reg.${lvl}` as MessageKey), sub: t("an.t.regularV", { b: Math.round(s.bedSd), w: Math.round(s.wakeSd ?? 0) }), tone: lvl === "good" ? "good" : lvl === "bad" ? "bad" : undefined });
    }
    out.push({ label: t("an.t.median"), value: `${num(median(xs))} ${unit}` });
  } else if (pid === "pulse") {
    const all = series(days, "pulse", longDates);
    const last2 = all.slice(-2), base = mean(present(all.slice(-32, -2)));
    if (base != null && last2.every((x) => x != null && x >= base + 7)) out.push({ label: t("an.t.alert"), value: `+${fmtInt(last2[1]! - base, lang)}`, sub: t("an.t.alertV"), tone: "bad" });
    const s = slope(v);
    if (s && s.n >= 10) out.push({ label: t("an.t.trend"), value: `${s.perDay > 0 ? "+" : "−"}${fmt(Math.abs(s.perDay * 30), lang)} ${unit}`, sub: t("an.t.per30"), tone: s.perDay < 0 ? "good" : "bad" });
    const r = Math.min(...xs);
    if (xs.length) out.push({ label: t("an.t.lowest"), value: `${fmtInt(r, lang)} ${unit}` });
  } else if (pid === "bp") {
    const wk = bpWeek(days, p.dates[p.dates.length - 1] ?? iso(new Date()));
    if (wk.morning) out.push({ label: t("an.t.morning"), value: `${wk.morning.sys}/${wk.morning.dia}`, sub: t("an.t.readings", { n: wk.morning.n }) });
    if (wk.evening) out.push({ label: t("an.t.evening"), value: `${wk.evening.sys}/${wk.evening.dia}`, sub: t("an.t.readings", { n: wk.evening.n }) });
    const cls = { ok: 0, elevated: 0, high: 0 };
    p.dates.forEach((d) => { const s = bpSummary(days[d]); [s.morning, s.evening].forEach((a) => { if (a) cls[bpClass(a.sys, a.dia)]++; }); });
    const total = cls.ok + cls.elevated + cls.high;
    if (total) out.push({ label: t("an.t.cats"), value: `${Math.round((cls.ok / total) * 100)}% · ${Math.round((cls.elevated / total) * 100)}% · ${Math.round((cls.high / total) * 100)}%`, sub: t("an.t.catsV") });
  } else if (pid === "feel") {
    const good = xs.filter((x) => x >= 4).length;
    out.push({ label: t("an.t.goodDays"), value: xs.length ? `${good} / ${xs.length}` : "—", tone: xs.length && good / xs.length >= 0.5 ? "good" : undefined });
    const s = slope(v);
    if (s && s.n >= 10) out.push({ label: t("an.t.trend"), value: s.perDay > 0.005 ? "↑" : s.perDay < -0.005 ? "↓" : "→", sub: t("an.t.per30v", { v: fmt(s.perDay * 30, lang) }), tone: s.perDay > 0.005 ? "good" : s.perDay < -0.005 ? "bad" : undefined });
  }
  return out;
}
