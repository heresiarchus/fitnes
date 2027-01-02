import type { MessageKey } from "../../i18n";
import { byWeekday, datesBetween, group, mean, present, record, series, stepZones, streaks, sum, trendLine, VALUE, walkEfficiency } from "../../lib/analytics";
import { addDays, ddmm, iso, mondayOf } from "../../lib/date";
import { fmt, fmtInt, monthName } from "../../lib/format";
import { exerciseName } from "../../lib/report";
import type { PainArea, WorkoutItem } from "../../lib/types";
import { workoutLabel } from "../../lib/workoutName";
import type { Kit, Sections } from "./kit";
import { bag, Quiet, Row, Sec } from "./rows";

/** Places to compare a walked distance with (km). Small and fixed: nothing is fetched or cached. */
const TRIPS: [number, MessageKey][] = [[190, "trip.kyivCherkasy"], [330, "trip.kyivRivne"], [475, "trip.kyivOdesa"], [540, "trip.kyivLviv"], [790, "trip.kyivWarsaw"], [1340, "trip.kyivBerlin"], [2400, "trip.kyivParis"], [40075, "trip.equator"]];

/** Steps, distance, workouts, strength, and what goes with a day of walking. */
export function moveSections({ t, lang, days, settings, dates, all, v, dl, few, next, corr, diff }: Kit, workouts: WorkoutItem[]): Sections {
  const sections: Sections = [];
  const steps = v("steps");
  const best = record(dates, steps);
  const weeks = group(dates, steps, "week", "sum").map((w) => ({ ...w, total: sum(present(steps.slice(dates.indexOf(w.start), dates.indexOf(w.end) + 1))) }));
  const bestWeek = weeks.reduce<typeof weeks[number] | null>((m, w) => (w.total > (m?.total ?? 0) ? w : m), null);
  const months = group(dates, steps, "month", "mean");
  const bestMonth = months.reduce<typeof months[number] | null>((m, x) => (x.v != null && x.v > (m?.v ?? 0) ? x : m), null);
  sections.push(
    <Sec key="rec" title={t("more.records")}>
      <Row label={t("more.bestDay")} value={best ? fmtInt(best.v, lang) : "—"} sub={best ? dl(best.date) : undefined} />
      <Row label={t("more.bestWeek")} value={bestWeek?.total ? fmtInt(bestWeek.total, lang) : "—"} sub={bestWeek?.total ? `${ddmm(bestWeek.start)}–${ddmm(bestWeek.end)}` : undefined} />
      <Row label={t("more.bestMonth")} value={bestMonth?.v ? `${fmtInt(bestMonth.v, lang)} ${t("more.perDay")}` : "—"} sub={bestMonth?.v ? monthName(bestMonth.start, lang) : undefined} />
    </Sec>,
  );
  const z = stepZones(steps);
  sections.push(
    <Sec key="zones" title={t("more.zones")}>
      <div className="zbar" aria-hidden="true">{z.map((p, i) => <i key={i} className={"z" + i} style={{ flex: p || 0.0001 }} />)}</div>
      {["< 5 000", "5 000–7 499", "7 500–9 999", "≥ 10 000"].map((l, i) => <Row key={l} label={`${l} · ${t(`more.zone${i}` as MessageKey)}`} value={`${Math.round(z[i] * 100)}%`} />)}
    </Sec>,
  );
  const wd = byWeekday(dates, steps);
  const types = (["normal", "duty", "postduty", "off"] as const).map((k) => [k, mean(present(dates.map((d) => (days[d]?.dayType === k ? days[d]?.steps ?? null : null))))] as const).filter(([, x]) => x != null);
  sections.push(
    <Sec key="wk" title={t("more.weekdays")}>
      <Row label={t("more.workdays")} value={fmtInt(mean(present(wd.slice(0, 5))), lang)} />
      <Row label={t("more.weekend")} value={fmtInt(mean(present(wd.slice(5))), lang)} />
      {types.map(([k, x]) => <Row key={k} label={t(`ctx.dayType.${k}` as MessageKey)} value={fmtInt(x, lang)} />)}
    </Sec>,
  );
  const kcal = v("kcal"), km = v("distance");
  const totalKm = sum(present(km)), allKm = sum(present(series(days, "distance", all)));
  const trip = [...TRIPS].reverse().find(([k]) => allKm >= k);
  const nextTrip = TRIPS.find(([k]) => allKm < k);
  const active = v("active");
  const s30 = streaks(all, series(days, "active", all), (x) => x >= 30);
  sections.push(
    <Sec key="act" title={t("more.activity")}>
      <Row label={t("more.kcal")} value={present(kcal).length ? `${fmtInt(mean(present(kcal)), lang)} ${t("more.perDay")}` : "—"} sub={present(kcal).length ? t("more.kcalSub", { max: fmtInt(record(dates, kcal)!.v, lang), sum: fmtInt(sum(present(kcal)), lang) }) : undefined} />
      <Row label={t("more.distance")} value={`${fmt(totalKm, lang)} ${t("an.u.km")}`} sub={t("more.distAll", { km: fmt(allKm, lang, 0) })} />
      {trip && <Row label={t("more.distLike")} value={t(trip[1])} sub={nextTrip ? t("more.distNext", { km: fmt(nextTrip[0] - allKm, lang, 0), to: t(nextTrip[1]) }) : undefined} tone="good" />}
      <Row label={t("more.activeStreak")} value={t("an.t.days", { n: s30.current })} sub={t("an.t.longest", { n: s30.longest.length })} />
      <Row label={t("more.activeAvg")} value={present(active).length ? `${fmtInt(mean(present(active)), lang)} ${t("an.u.min")}` : "—"} />
    </Sec>,
  );
  const ws = workouts.filter((w) => !w.deleted && w.date >= dates[0]);
  const eff = walkEfficiency(workouts.filter((w) => !w.deleted));
  const effHalf = Math.floor(eff.length / 2);
  const effChange = eff.length >= 6 ? ((mean(eff.slice(effHalf).map((e) => e.v))! / mean(eff.slice(0, effHalf).map((e) => e.v))!) - 1) * 100 : null;
  const longest = ws.reduce<typeof ws[number] | null>((m, w) => (w.durationMin > (m?.durationMin ?? 0) ? w : m), null);
  sections.push(
    <Sec key="wo" title={t("more.workouts")}>
      <Row label={t("more.woCount")} value={String(ws.length)} sub={ws.length ? t("more.woSub", { min: fmtInt(sum(ws.map((w) => w.durationMin)), lang), hr: fmtInt(mean(ws.map((w) => w.avgHr).filter((x): x is number => x != null)), lang) }) : t("more.woNone")} />
      {longest && <Row label={t("more.woLongest")} value={`${fmtInt(longest.durationMin, lang)} ${t("an.u.min")}`} sub={`${workoutLabel(t, longest.type)} · ${dl(longest.date)}${longest.distanceKm ? ` · ${fmt(longest.distanceKm, lang)} ${t("an.u.km")}` : ""}`} />}
      {(() => {
        // Rounded to whole percent: a change under 0.5% reads as plain "0%" with no colour.
        const r = effChange == null ? null : Math.round(effChange);
        return <Row label={t("more.eff")} value={r == null ? "—" : `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r)}%`} sub={r == null ? few(eff.length, 6) : t("more.effSub")} tone={r == null || r === 0 ? undefined : r > 0 ? "good" : "bad"} />;
      })()}
    </Sec>,
  );
  // Strength: days per week, records per exercise, pain on strength days.
  const weeksStr = Array.from({ length: 4 }, (_, k) => {
    const mon = addDays(mondayOf(new Date()), -7 * k);
    return datesBetween(iso(mon), iso(addDays(mon, 6))).filter((d) => days[d]?.strength?.length).length;
  });
  const recs = new Map<string, { reps: number; sets: number; kg: number; date: string; name: string }>();
  all.forEach((d) => days[d].strength?.forEach((e) => {
    const key = e.id ?? e.name ?? "?";
    const r = recs.get(key) ?? { reps: 0, sets: 0, kg: 0, date: d, name: exerciseName(t, e) };
    if (e.reps * e.sets > r.reps * r.sets) Object.assign(r, { reps: e.reps, sets: e.sets, date: d });
    if ((e.kg ?? 0) > r.kg) r.kg = e.kg ?? 0;
    recs.set(key, r);
  }));
  const painOn = (area: PainArea, str: boolean) => present(dates.filter((d) => !!days[d]?.strength?.length === str).map((d) => days[d]?.pain?.[area] ?? null));
  sections.push(
    <Sec key="str" title={t("more.strength")}>
      <Row label={t("more.strWeeks")} value={weeksStr.slice().reverse().join(" · ")} sub={t("more.strWho")} tone={weeksStr[0] >= 2 ? "good" : undefined} />
      {[...recs.values()].map((r) => <Row key={r.name} label={r.name} value={`${r.sets}×${r.reps}${r.kg ? ` · ${fmt(r.kg, lang)} ${t("an.u.kg")}` : ""}`} sub={dl(r.date)} />)}
      {(["back", "foot", "shoulder"] as PainArea[]).map((a) => {
        const on = painOn(a, true), off = painOn(a, false);
        if (!on.length || !off.length) return null;
        return <Row key={a} label={t("more.painStr", { area: t(`form.pain.${a}` as MessageKey).split(",")[0] })} value={`${fmt(mean(on), lang)} / ${fmt(mean(off), lang)}`} sub={t("more.painStrSub")} tone={mean(on)! > mean(off)! + 1 ? "bad" : undefined} />;
      })}
    </Sec>,
  );
  const goalSteps = settings.goals.find((g) => g.metric === "steps" && g.on)?.target ?? 7000;
  const sleepAfter = (ok: boolean) => present(dates.filter((d) => days[d]?.steps != null && (days[d]!.steps! >= goalSteps) === ok).map((d) => VALUE.sleep(days[next(d)])));
  const mb = bag();
  const strWeeks = group(dates, dates.map((d) => (days[d]?.strength?.length ? 1 : 0)), "week", "sum");
  sections.push(
    <Sec key="links" title={t("more.links")} help={t("more.linksHelp")}>
      {diff(mb, t("more.l.stepsSleep"), sleepAfter(true).map((h) => h * 60), sleepAfter(false).map((h) => h * 60), t("an.u.min"), (x) => fmt(x, lang, 0), "more.longer", "more.shorter")}
      {corr(mb, t("more.l.stepsFeel"), "steps", "feel", 0, "more.l.moreBetter", "more.l.moreWorse")}
      {corr(mb, t("more.l.stepsWeight"), "steps", "weight", 7, "more.l.moreHeavier", "more.l.moreLighter")}
      {(() => {
        const wv = trendLine(series(days, "weight", dates));
        const deltas = strWeeks.map((w) => {
          const i0 = dates.indexOf(w.start), i1 = dates.indexOf(w.end);
          return wv[i1] != null && wv[i0] != null ? { str: (w.v ?? 0) * 7 >= 2, d: wv[i1]! - wv[i0]! } : null;
        }).filter((x): x is { str: boolean; d: number } => x != null);
        return diff(mb, t("more.l.strWeight"), deltas.filter((x) => x.str).map((x) => x.d), deltas.filter((x) => !x.str).map((x) => x.d), t("an.u.kg"), (x) => fmt(x, lang, 2), "more.l.heavier", "more.l.lighter");
      })()}
      <Quiet b={mb} />
    </Sec>,
  );
  return sections;
}
