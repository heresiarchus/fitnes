import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { WeeklySummary } from "../components/WeeklySummary";
import { DoctorReport } from "../components/DoctorReport";
import { Head } from "../components/Head";
import { HistoryCharts } from "../components/HistoryCharts";
import { MonthBloom } from "../components/MonthBloom";
import { PeriodNav } from "../components/PeriodNav";
import { SparkRows } from "../components/SparkRows";
import { MetricChart } from "../components/MetricChart";
import { useI18n } from "../i18n";
import { daysToCsv } from "../lib/csv";
import { ddmm, iso, monthDates, parseIso, weekDates } from "../lib/date";
import { type Bucket, group, series } from "../lib/analytics";
import { fmtInt, fmtKg, monthName } from "../lib/format";
import { weightSeries } from "../lib/stats";
import { buildReport } from "../lib/report";
import type { DaysMap, Settings } from "../lib/types";
import { downloadFile, printPage } from "../lib/download";

type Kind = "week" | "month" | "all";

export function Reports({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const [kind, setKind] = useState<Kind>("week");
  const [offset, setOffset] = useState(0);
  const [copyLabel, setCopyLabel] = useState(t("reports.copy"));
  const dates = kind === "week" ? weekDates(offset) : monthDates(offset);
  const prev = kind === "week" ? weekDates(offset - 1) : monthDates(offset - 1);
  const label = kind === "week"
    ? `${t("week.title")} ${ddmm(dates[0])}–${ddmm(dates[dates.length - 1])}`
    : monthName(dates[0], lang);
  const report = buildReport(days, dates, prev, settings.phase, t, lang, settings.habits);

  const switchKind = (k: Kind) => { setKind(k); setOffset(0); setPicked(null); };

  const nav = useNavigate();
  const [picked, setPicked] = useState<{ c: "w" | "s"; i: number } | null>(null);
  const pick = (c: "w" | "s") => (i: number | null) => setPicked(i == null ? null : { c, i });
  const wPts = weightSeries(days, dates);
  const at = new Map(wPts.map((p) => [p.i, p]));
  const wBuckets: Bucket[] = dates.map((d, i) => ({ key: d, start: d, end: d, v: at.get(i)?.v ?? null, n: at.has(i) ? 1 : 0 }));
  const wAvg = dates.map((_, i) => at.get(i)?.avg ?? null);
  const sBuckets = group(dates, series(days, "steps", dates), "day", "sum");
  const dayTick = (b: Bucket) => b.start.slice(8).replace(/^0/, "");
  const dayPop = (b: Bucket, value: string, sub?: string) => (
    <>
      <span>{parseIso(b.start).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { day: "numeric", month: "short" })}</span>
      <b>{b.v == null ? t("an.noDay") : value}</b>
      {b.v != null && sub && <small>{sub}</small>}
      <button type="button" className="compact primary" onClick={() => nav(`/log?date=${b.start}`)}>{t("an.open.day")}</button>
    </>
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopyLabel(t("reports.copied"));
    } catch {
      const ta = document.getElementById("report-text") as HTMLTextAreaElement | null;
      ta?.focus();
      ta?.select();
      setCopyLabel(t("reports.copyManual"));
    }
    setTimeout(() => setCopyLabel(t("reports.copy")), 2000);
  }

  function exportCsv() {
    const csv = daysToCsv(Object.values(days), t);
    downloadFile(`fitnes-${iso(new Date())}.csv`, csv, "text/csv;charset=utf-8");
  }

  return (
    <>
      <header className="page-head">
        <h1>{t("reports.title")}</h1>
        <div className="seg full no-print" role="tablist">
          {(["week", "month", "all"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "on" : ""} onClick={() => switchKind(k)}>
              {t(k === "week" ? "reports.week" : k === "month" ? "reports.month" : "hist.tab")}
            </button>
          ))}
        </div>
      </header>

      {kind === "all" ? <HistoryCharts days={days} /> : (<>
      <section className="block">
        <PeriodNav label={label} offset={offset} onChange={(n) => { setOffset(n); setPicked(null); }}
          prevLabel={t("common.prev")} nextLabel={t("common.next")} nowLabel={t("common.current")} />
        <SparkRows days={days} settings={settings} kind={kind} offset={offset} />
      </section>

      {kind === "month" && <MonthBloom days={days} dates={dates} />}

      <section className="block">
        <Head title={t("chart.weightPeriod")} help={t("chart.weightLegend")} />
        {wPts.length < 2 ? <p className="empty">{t("chart.weightEmpty")}</p> : (
          <MetricChart buckets={wBuckets} smooth={wAvg} kind="line" hue={["#a78bfa", "#7c3aed"]} zeroBase={false} minSpan={3} picked={picked?.c === "w" ? picked.i : null} onPick={pick("w")}
            label={(b) => (b.v == null ? "" : `${ddmm(b.start)}: ${fmtKg(b.v, lang)}`)} tick={dayTick}
            pop={(b, i) => dayPop(b, `${fmtKg(b.v, lang)} ${t("common.kg")}`, wAvg[i] != null ? t("chart.avg7", { v: fmtKg(wAvg[i], lang) }) : undefined)} />
        )}
      </section>

      <section className="block">
        <Head title={t("chart.steps")} help={settings.stepGoal != null ? t("chart.stepsLegend") : undefined} />
        {!sBuckets.some((b) => b.v != null) ? <p className="empty">{t("chart.stepsEmpty")}</p> : (
          <MetricChart buckets={sBuckets} kind="bar" goal={settings.stepGoal} hue={["#4ade80", "#16a34a"]} zeroBase picked={picked?.c === "s" ? picked.i : null} onPick={pick("s")}
            label={(b) => (b.v == null ? "" : `${ddmm(b.start)}: ${fmtInt(b.v, lang)}`)} tick={dayTick} pop={(b) => dayPop(b, fmtInt(b.v, lang))} />
        )}
      </section>

      <section className="block">
        <Head title={t("reports.text")} />
        <textarea id="report-text" className="report" readOnly value={report} aria-label={t("reports.text")} rows={Math.min(30, report.split("\n").length + 1)} />
        <div className="actions no-print"><button type="button" className="primary" onClick={copy}>{copyLabel}</button></div>
      </section>

      </>)}

      <WeeklySummary days={days} settings={settings} always />
      <DoctorReport days={days} settings={settings} />
      <section className="block no-print">
        <Head title={t("reports.export")} />
        <div className="actions">
          <button type="button" onClick={exportCsv}>{t("reports.csv")}</button>
          <button type="button" onClick={() => printPage("Fitnes")}>{t("reports.print")}</button>
        </div>
      </section>
    </>
  );
}
