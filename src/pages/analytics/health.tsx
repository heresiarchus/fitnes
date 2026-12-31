import type { MessageKey } from "../../i18n";
import { bpClass, lagged, linkStrength, mean, type MetricId, present, slope, spearman, streaks, VALUE } from "../../lib/analytics";
import { fmt, fmtInt } from "../../lib/format";
import { bpSummary } from "../../lib/stats";
import type { DiaryItem } from "../../lib/types";
import type { Kit, Sections } from "./kit";
import { hasEvent } from "./metrics";
import { bag, Quiet, Row, Sec } from "./rows";

/** Pulse, blood pressure, how one feels, the diary, and the table of every link that holds. */
export function healthSections({ t, lang, days, dates, all, v, dl, few, next, link, diff }: Kit, diaryItems: DiaryItem[]): Sections {
  const sections: Sections = [];
  const hr = v("pulse");
  const short = dates.filter((d) => (VALUE.sleep(days[d]) ?? 99) < 6), normal = dates.filter((d) => (VALUE.sleep(days[d]) ?? 0) >= 7);
  const hb = bag(), bb = bag(), fb = bag(), db = bag();
  const busy = dates.filter((d) => (days[d]?.steps ?? 0) >= 10000), calm = dates.filter((d) => days[d]?.steps != null && days[d]!.steps! < 5000);
  sections.push(
    <Sec key="hr" title={t("an.m.pulse")}>
      <Row label={t("more.hr90")} value={present(hr).length ? `${fmtInt(mean(present(hr)), lang)} ${t("an.u.bpm")}` : "—"} sub={(() => { const s = slope(hr); return s && s.n >= 10 ? t("an.t.per30v", { v: `${s.perDay > 0 ? "+" : "−"}${fmt(Math.abs(s.perDay * 30), lang)}` }) : undefined; })()} />
      {diff(hb, t("more.l.sleepHr"), present(short.map((d) => days[d]?.restingHr ?? null)), present(normal.map((d) => days[d]?.restingHr ?? null)), t("an.u.bpm"), (x) => fmt(x, lang, 1), "more.higher", "more.lower")}
      {diff(hb, t("more.l.loadHr"), present(busy.map((d) => days[next(d)]?.restingHr ?? null)), present(calm.map((d) => days[next(d)]?.restingHr ?? null)), t("an.u.bpm"), (x) => fmt(x, lang, 1), "more.higher", "more.lower")}
      <Quiet b={hb} />
    </Sec>,
  );
  const sys = v("bpSys"), dia = v("bpDia");
  const firstHalf = Math.floor(dates.length / 2);
  const s0 = mean(present(sys.slice(0, firstHalf))), s1 = mean(present(sys.slice(firstHalf)));
  const w0 = mean(present(v("weight").slice(0, firstHalf))), w1 = mean(present(v("weight").slice(firstHalf)));
  const episodes = dates.reduce((n, d) => n + (days[d]?.bpEpisodes?.length ?? 0), 0);
  const epHours = dates.flatMap((d) => (days[d]?.bpEpisodes ?? []).map((e) => e.time?.slice(0, 2))).filter(Boolean);
  sections.push(
    <Sec key="bp" title={t("an.m.bp")} help={t("more.bpHelp")}>
      <Row label={t("more.bpTrend")} value={present(sys).length ? `${fmtInt(mean(present(sys)), lang)}/${fmtInt(mean(present(dia)), lang)}` : "—"} sub={(() => { const s = slope(sys); return s && s.n >= 10 ? t("more.bpSlope", { v: `${s.perDay > 0 ? "+" : "−"}${fmt(Math.abs(s.perDay * 30), lang)}` }) : few(present(sys).length, 10); })()} />
      <Row label={t("more.bpWeight")} value={s0 != null && s1 != null && w0 != null && w1 != null ? t("more.bpWeightV", { exp: fmt((w1 - w0) * 1.05, lang), act: fmt(s1 - s0, lang) }) : "—"} sub={t("more.bpWeightSub")} />
      {diff(bb, t("more.l.sleepBp"), present(short.map((d) => bpSummary(days[d]).morning?.sys ?? null)), present(normal.map((d) => bpSummary(days[d]).morning?.sys ?? null)), t("an.u.mmhg"), (x) => fmt(x, lang, 0), "more.higher", "more.lower")}
      <Row label={t("more.bpEpisodes")} value={String(episodes)} sub={epHours.length ? t("more.bpEpHours", { h: [...new Set(epHours)].sort().join(", ") }) : undefined} />
      <Row label={t("more.bpShare")} value={(() => {
        const c = { ok: 0, elevated: 0, high: 0 };
        dates.forEach((d) => { const s = bpSummary(days[d]); [s.morning, s.evening].forEach((a) => { if (a) c[bpClass(a.sys, a.dia)]++; }); });
        const n = c.ok + c.elevated + c.high;
        return n ? `${Math.round((c.ok / n) * 100)}% · ${Math.round((c.elevated / n) * 100)}% · ${Math.round((c.high / n) * 100)}%` : "—";
      })()} sub={t("an.t.catsV")} />
      <Quiet b={bb} />
    </Sec>,
  );
  const am = v("energyAm"), pm = v("energyPm");
  const flags = dates.flatMap((d) => days[d]?.flags ?? []);
  const flagCounts = [...new Set(flags)].map((f) => `${t(`flag.${f}` as MessageKey)} ×${flags.filter((x) => x === f).length}`);
  const painFree = streaks(all, all.map((d) => (hasEvent(days[d]) ? 0 : 1)), (x) => x === 1);
  const good = dates.filter((d) => (days[d]?.feel ?? 0) >= 4), bad = dates.filter((d) => days[d]?.feel != null && days[d]!.feel! <= 2);
  const prevSleep = (ds: string[]) => present(ds.map((d) => VALUE.sleep(days[d]))).map((h) => h * 60);
  const prevSteps = (ds: string[]) => present(ds.map((d) => days[next(d, -1)]?.steps ?? null));
  sections.push(
    <Sec key="feel" title={t("more.feelTitle")}>
      <Row label={t("more.energy2")} value={`${fmt(mean(present(am)), lang)} / ${fmt(mean(present(pm)), lang)}`} sub={t("more.energySub")} />
      <Row label={t("more.flags")} value={flags.length ? String(flags.length) : "0"} sub={flagCounts.join(" · ") || t("more.noFlags")} tone={flags.length ? "bad" : "good"} />
      <Row label={t("more.painFree")} value={t("an.t.days", { n: painFree.current })} sub={t("an.t.longest", { n: painFree.longest.length })} />
      {diff(fb, t("more.l.goodSleep"), prevSleep(good), prevSleep(bad), t("an.u.min"), (x) => fmt(x, lang, 0), "more.longer", "more.shorter")}
      {diff(fb, t("more.l.goodSteps"), prevSteps(good), prevSteps(bad), t("an.u.steps"), (x) => fmtInt(x, lang), "more.moreSteps", "more.fewerSteps")}
      <Quiet b={fb} />
    </Sec>,
  );
  const diary = diaryRatings(diaryItems, dates);
  sections.push(
    <Sec key="diary" title={t("more.diary")}>
      <Row label={t("more.diaryAvg")} value={diary.avg == null ? "—" : `${fmt(diary.avg, lang)} / 10`} sub={diary.n ? t("more.diaryN", { n: diary.n }) : undefined} />
      {diary.best && <Row label={t("more.diaryBest")} value={`${diary.best.rating}/10`} sub={`${diary.best.event} · ${dl(diary.best.date)}`} tone="good" />}
      {diary.worst && <Row label={t("more.diaryWorst")} value={`${diary.worst.rating}/10`} sub={`${diary.worst.event} · ${dl(diary.worst.date)}`} tone="bad" />}
      {link(db, t("more.l.diarySleep"), spearman(dates.map((d) => diary.byDay.get(d) ?? null), v("sleep")), "more.l.higherBetter", "more.l.higherWorse")}
      {link(db, t("more.l.diarySteps"), spearman(dates.map((d) => diary.byDay.get(d) ?? null), v("steps")), "more.l.higherBetter", "more.l.higherWorse")}
      <Quiet b={db} />
    </Sec>,
  );
  // L11: every pair, only links that hold on these days.
  const PAIRS: [MetricId, MetricId, number][] = [
    ["steps", "sleep", 1], ["sleep", "steps", 0], ["sleep", "feel", 0], ["sleep", "energyAm", 0], ["steps", "feel", 0], ["active", "feel", 0],
    ["sleep", "pulse", 0], ["active", "pulse", 1], ["sleep", "bpSys", 0], ["steps", "bpSys", 1], ["pulse", "feel", 0], ["weight", "bpSys", 0],
  ];
  const rows = PAIRS.map(([a, b, lag]) => ({ a, b, lag, r: spearman(...lagged(days, dates, a, b, lag)) }))
    .filter((x) => x.r && x.r.sure && linkStrength(x.r.rho) !== "none")
    .sort((x, y) => Math.abs(y.r!.rho) - Math.abs(x.r!.rho));
  sections.push(
    <Sec key="table" title={t("more.table")} help={t("more.tableHelp")}>
      {rows.length ? rows.map((x) => (
        <Row key={x.a + x.b + x.lag} label={`${t(`more.m.${x.a}` as MessageKey)} → ${t(`more.m.${x.b}` as MessageKey)}${x.lag ? ` ${t("more.nextDay")}` : ""}`}
          value={`${t(`more.str.${linkStrength(x.r!.rho)}` as MessageKey)} ${x.r!.rho > 0 ? "↑↑" : "↑↓"}`} sub={t("more.linkSub", { n: x.r!.n })} />
      )) : <Row label={t("more.tableNone")} value="" sub={t("more.tableNoneSub")} />}
    </Sec>,
  );
  return sections;
}

/** Diary ratings by day (the mean of that day's entries). */
function diaryRatings(items: DiaryItem[], dates: string[]) {
  const inRange = items.filter((x) => !x.deleted && x.rating != null && x.date >= dates[0] && x.date <= dates[dates.length - 1]);
  const byDay = new Map<string, number>();
  const groups = new Map<string, number[]>();
  inRange.forEach((x) => groups.set(x.date, [...(groups.get(x.date) ?? []), x.rating!]));
  groups.forEach((rs, d) => byDay.set(d, mean(rs)!));
  const sorted = [...inRange].sort((a, b) => a.rating! - b.rating!);
  return { avg: mean(inRange.map((x) => x.rating!)), n: inRange.length, best: sorted.at(-1), worst: sorted[0], byDay };
}
