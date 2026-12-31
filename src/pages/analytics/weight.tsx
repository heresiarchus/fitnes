import { Link } from "react-router-dom";
import { WeightTrail } from "../../components/WeightTrail";
import type { MessageKey } from "../../i18n";
import { bmi, bmiClass, datesBetween, group, kcalPerDay, mean, present, series, trendLine, walkKcal, weekRhythm, weightView } from "../../lib/analytics";
import { ddmm } from "../../lib/date";
import { fmt, fmtInt, fmtKg } from "../../lib/format";
import { startWeight } from "../../lib/weightPath";
import type { Kit, Sections } from "./kit";
import { bag, Quiet, Row, Sec } from "./rows";

/** The way of the weight: plateau, weekly rhythm, BMI, the best and the worst weeks, energy. */
export function weightSections({ t, lang, loc, days, settings, dates, all, v, few, corr, diff }: Kit): Sections {
  const sections: Sections = [];
  sections.push(<WeightTrail key="trail" days={days} settings={settings} />);
  const w = v("weight");
  const allW = series(days, "weight", all);
  const wv = weightView(allW);
  const cur = present(wv.trend).at(-1);
  const rhythm = weekRhythm(all.slice(-90), allW.slice(-90));
  const monday = rhythm[0], mid = mean(present(rhythm.slice(2, 5)));
  const wdName = (i: number) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: "long" });
  const peak = present(rhythm).length ? rhythm.indexOf(Math.max(...present(rhythm))) : -1;
  sections.push(
    <Sec key="plat" title={t("more.plateau")}>
      <Row label={t("more.plateauNow")} value={wv.plateau ? t("more.yes") : t("more.no")} sub={wv.plateau ? t("an.t.plateauV") : t("more.plateauNo")} tone={wv.plateau ? "bad" : "good"} />
      <Row label={t("more.rhythm")} value={peak >= 0 ? t("more.rhythmPeak", { day: wdName(peak) }) : "—"} sub={monday != null && mid != null ? t("more.rhythmSub", { d: `${monday - mid > 0 ? "+" : "−"}${fmt(Math.abs(monday - mid), lang, 2)}` }) : few(present(allW.slice(-90)).length, 14)} />
    </Sec>,
  );
  const h = settings.heightCm;
  const b = cur && h ? bmi(cur, h) : null;
  sections.push(
    <Sec key="bmi" title={t("more.bmi")} help={t("more.bmiWho")}>
      {b ? <Row label={t("more.bmiNow")} value={fmt(b, lang)} sub={t(`more.bmi.${bmiClass(b)}` as MessageKey)} /> : <Row label={t("more.bmiNow")} value="—" sub={<Link to="/settings/data">{t("more.needHeight")}</Link>} />}
      {b && present(allW).length > 1 && h && <Row label={t("more.bmiStart")} value={fmt(bmi(startWeight(settings, days)!, h), lang)} />}
    </Sec>,
  );
  const weeks = group(all, wv.trend, "week", "mean").map((wk) => {
    const i0 = all.indexOf(wk.start), i1 = all.indexOf(wk.end);
    const t0 = wv.trend[i0], t1 = wv.trend[i1];
    return t0 != null && t1 != null && i1 - i0 >= 5 ? { ...wk, d: t1 - t0 } : null;
  }).filter((x): x is NonNullable<typeof x> => x != null);
  const bestW = weeks.reduce<typeof weeks[number] | null>((m, x) => (x.d < (m?.d ?? Infinity) ? x : m), null);
  const worstW = weeks.reduce<typeof weeks[number] | null>((m, x) => (x.d > (m?.d ?? -Infinity) ? x : m), null);
  const ctx = (wk: { start: string; end: string }) => {
    const ds = datesBetween(wk.start, wk.end);
    return t("more.weekCtx", { steps: fmtInt(mean(present(series(days, "steps", ds))), lang), sleep: fmt(mean(present(series(days, "sleep", ds))), lang), str: ds.filter((d) => days[d]?.strength?.length).length });
  };
  sections.push(
    <Sec key="weeks" title={t("more.weeksBW")}>
      <Row label={t("more.bestWeekW")} value={bestW ? `${fmtKg(bestW.d, lang, 2)} ${t("an.u.kg")}` : "—"} sub={bestW ? `${ddmm(bestW.start)}–${ddmm(bestW.end)} · ${ctx(bestW)}` : few(weeks.length, 2)} tone="good" />
      <Row label={t("more.worstWeekW")} value={worstW ? `${worstW.d > 0 ? "+" : ""}${fmtKg(worstW.d, lang, 2)} ${t("an.u.kg")}` : "—"} sub={worstW ? `${ddmm(worstW.start)}–${ddmm(worstW.end)} · ${ctx(worstW)}` : undefined} tone="bad" />
    </Sec>,
  );
  const kw = wv.kgWeek28;
  sections.push(
    <Sec key="energy" title={t("more.energy")}>
      <Row label={t("more.deficit")} value={kw != null && kw < 0 ? `≈ ${fmtInt(kcalPerDay(kw), lang)} ${t("more.kcalDay")}` : "—"} sub={t("more.deficitSub")} />
      {cur && <Row label={t("more.whatIf")} value={`≈ ${fmtInt(walkKcal(2000, cur, h ?? undefined) * 7, lang)} ${t("more.kcalWeek")}`} sub={t("more.whatIfSub", { kg: fmt((walkKcal(2000, cur, h ?? undefined) * 7) / 7700 * 4.3, lang, 1) })} />}
    </Sec>,
  );
  const wb = bag();
  const sleepWeeks = group(dates, v("sleep"), "week", "mean");
  const trendW = trendLine(w);
  const pairs = sleepWeeks.map((sw) => {
    const i0 = dates.indexOf(sw.start), i1 = dates.indexOf(sw.end);
    return sw.v != null && trendW[i0] != null && trendW[i1] != null && i1 - i0 >= 5 ? { s: sw.v, d: trendW[i1]! - trendW[i0]! } : null;
  }).filter((x): x is { s: number; d: number } => x != null);
  sections.push(
    <Sec key="links" title={t("more.links")} help={t("more.linksHelp")}>
      {diff(wb, t("more.l.sleepWeight"), pairs.filter((x) => x.s < 6.5).map((x) => x.d), pairs.filter((x) => x.s >= 7).map((x) => x.d), t("an.u.kg"), (x) => fmt(x, lang, 2), "more.l.heavier", "more.l.lighter")}
      {corr(wb, t("more.l.stepsWeight"), "steps", "weight", 7, "more.l.moreHeavier", "more.l.moreLighter")}
      <Quiet b={wb} />
    </Sec>,
  );
  return sections;
}
