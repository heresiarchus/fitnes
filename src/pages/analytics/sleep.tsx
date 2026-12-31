import { SleepRibbon } from "../../components/SleepRibbon";
import { present, record, series, sleepView, streaks, VALUE } from "../../lib/analytics";
import { fmt, fmtInt } from "../../lib/format";
import type { Kit, Sections } from "./kit";
import { bag, Quiet, Row, Sec } from "./rows";

/** The nights: the best ones, the rhythm, the debt, and what sleep goes with. */
export function sleepSections({ t, lang, days, settings, dates, all, v, dl, next, corr, diff }: Kit): Sections {
  const sections: Sections = [];
  sections.push(<SleepRibbon key="ribbon" days={days} dates={dates} />);
  const s = v("sleep");
  const longest = record(dates, s);
  const sv = sleepView(days, dates);
  const bed = dates.filter((d) => days[d]?.sleepStart).map((d) => ({ d, m: ((parseInt(days[d]!.sleepStart!.slice(-5, -3), 10) * 60 + parseInt(days[d]!.sleepStart!.slice(-2), 10)) - 18 * 60 + 1440) % 1440 }));
  const earliest = bed.reduce<{ d: string; m: number } | null>((m, x) => (x.m < (m?.m ?? Infinity) ? x : m), null);
  const s7 = streaks(all, series(days, "sleep", all), (x) => x >= 7);
  const hm = (m: number) => { const x = (m + 18 * 60) % 1440; return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; };
  sections.push(
    <Sec key="best" title={t("more.bestSleep")}>
      <Row label={t("more.longestNight")} value={longest ? `${fmt(longest.v, lang)} ${t("an.u.h")}` : "—"} sub={longest ? dl(longest.date) : undefined} />
      <Row label={t("more.earliestBed")} value={earliest ? hm(earliest.m) : "—"} sub={earliest ? dl(earliest.d) : undefined} />
      <Row label={t("more.sleepStreak")} value={t("an.t.days", { n: s7.current })} sub={t("an.t.longest", { n: s7.longest.length })} />
    </Sec>,
    <Sec key="rhythm" title={t("more.sleepRhythm")} help={t("more.sleepHelp")}>
      <Row label={t("more.jetlag")} value={sv.jetlagMin == null ? "—" : `${sv.jetlagMin > 0 ? "+" : "−"}${fmtInt(Math.abs(sv.jetlagMin), lang)} ${t("an.u.min")}`} sub={t("more.jetlagSub")} tone={sv.jetlagMin != null && Math.abs(sv.jetlagMin) > 60 ? "bad" : undefined} />
      <Row label={t("more.debt")} value={sv.debt7 == null ? "—" : `${fmt(sv.debt7, lang)} ${t("an.u.h")}`} sub={t("more.debtSub")} tone={sv.debt7 != null && sv.debt7 >= 3 ? "bad" : undefined} />
      <Row label={t("an.t.regular")} value={sv.bedSd == null ? "—" : t("an.t.regularV", { b: Math.round(sv.bedSd), w: Math.round(sv.wakeSd ?? 0) })} sub={t("more.regSub")} />
    </Sec>,
  );
  const goalSteps = settings.goals.find((g) => g.metric === "steps" && g.on)?.target ?? 7000;
  const sb = bag();
  const after = (ok: boolean) => present(dates.filter((d) => days[d]?.steps != null && (days[d]!.steps! >= goalSteps) === ok).map((d) => VALUE.sleep(days[next(d)]))).map((h) => h * 60);
  sections.push(
    <Sec key="links" title={t("more.links")} help={t("more.linksHelp")}>
      {diff(sb, t("more.l.stepsSleep"), after(true), after(false), t("an.u.min"), (x) => fmt(x, lang, 0), "more.longer", "more.shorter")}
      {corr(sb, t("more.l.sleepFeel"), "sleep", "feel", 0, "more.l.longerBetter", "more.l.longerWorse")}
      {corr(sb, t("more.l.sleepEnergy"), "sleep", "energyAm", 0, "more.l.longerBetter", "more.l.longerWorse")}
      <Quiet b={sb} />
    </Sec>,
  );
  return sections;
}
