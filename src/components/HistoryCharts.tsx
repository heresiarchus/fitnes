import { useState } from "react";
import { useItems } from "../db";
import { useI18n } from "../i18n";
import type { Bucket } from "../lib/analytics";
import { axis } from "../lib/chart";
import { fmt, fmtKg, monthName } from "../lib/format";
import { monthlyWeights } from "../lib/history";
import type { DaysMap } from "../lib/types";
import { Head } from "./Head";
import { MetricChart } from "./MetricChart";
import { Plot } from "./Plot";

const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1;
/** Every month from the first to the last, "2024-05". */
const monthsBetween = (a: string, b: string) => Array.from({ length: monthIndex(b) - monthIndex(a) + 1 }, (_, i) => {
  const k = monthIndex(a) + i;
  return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`;
});
/** Years under the chart: at each January, or at the start when there is none. */
const yearAt = (m: string, i: number, all: string[]) => (m.endsWith("-01") || (i === 0 && !all.some((x) => x.endsWith("-01"))) ? m.slice(0, 4) : "");

/** All-time view: monthly weight and monthly kilometres from imported history plus logged days. */
export function HistoryCharts({ days }: { days: DaysMap }) {
  const { t, lang } = useI18n();
  const [pickedW, setPickedW] = useState<number | null>(null);
  const [pickedM, setPickedM] = useState<number | null>(null);
  const weights = monthlyWeights(days);
  const months = [...(useItems("hmonth") ?? [])].sort((a, b) => a.month.localeCompare(b.month));
  if (weights.length < 2 && !months.length) return <section className="block"><p className="empty">{t("hist.empty")}</p></section>;

  const wChart = () => {
    const all = monthsBetween(weights[0].month, weights[weights.length - 1].month);
    const kg = new Map(weights.map((w) => [w.month, w.kg]));
    const buckets: Bucket[] = all.map((m) => ({ key: m, start: m + "-01", end: m + "-28", v: kg.get(m) ?? null, n: kg.has(m) ? 1 : 0 }));
    const name = (b: Bucket) => monthName(b.start, lang);
    return (
      <MetricChart buckets={buckets} kind="line" hue={["#a78bfa", "#7c3aed"]} zeroBase={false} minSpan={10} breakAfter={12} picked={pickedW} onPick={setPickedW}
        label={(b) => (b.v == null ? "" : `${name(b)}: ${fmtKg(b.v, lang)}`)} tick={(b) => yearAt(b.key, all.indexOf(b.key), all)}
        pop={(b) => <><span>{name(b)}</span><b>{b.v == null ? t("hist.noMonth") : `${fmtKg(b.v, lang)} ${t("common.kg")}`}</b></>} />
    );
  };

  const aChart = () => {
    const all = monthsBetween(months[0].month, months[months.length - 1].month);
    const by = new Map(months.map((m) => [m.month, m]));
    const scale = axis(months.map((m) => m.walkKm + m.runKm + m.bikeKm).concat(10), { zero: true });
    const say = (i: number) => {
      const m = by.get(all[i]);
      return m ? [["k-walk", t("hist.walk"), m.walkKm], ["k-run", t("hist.run"), m.runKm], ["k-bike", t("hist.bike"), m.bikeKm]] as [string, string, number][] : [];
    };
    return (
      <>
        <div className="mchart">
          <Plot n={all.length} scale={scale} labels={all.map((m, i) => ({ i, text: yearAt(m, i, all) })).filter((x) => x.text)} name={t("hist.activity")} onBlank={() => setPickedM(null)}
            over={(f) => pickedM != null && (
              <div className="mpop" role="dialog" aria-label={monthName(all[pickedM] + "-01", lang)} style={{ left: Math.min(f.w - 82, Math.max(82, f.X(pickedM))) }}>
                <span>{monthName(all[pickedM] + "-01", lang)}</span>
                {say(pickedM).filter((x) => x[2] > 0).map(([k, what, v]) => <small key={k}>{what}: <b className="inl">{fmt(v, lang)} {t("an.u.km")}</b></small>)}
                {!say(pickedM).some((x) => x[2] > 0) && <b>{t("hist.noMonth")}</b>}
              </div>
            )}>
            {({ X, Y, slot, h, t: top, b }) => {
              const bw = Math.max(2, Math.min(24, slot * 0.72));
              return (
                <>
                  {all.map((m, i) => {
                    let base = 0;
                    return say(i).map(([k, , v]) => {
                      const y = Y(base + v), height = Y(base) - y;
                      base += v;
                      return v > 0 ? <rect key={m + k} className={k} x={X(i) - bw / 2} y={y} width={bw} height={Math.max(0.5, height - (base > v ? 1 : 0))} rx={Math.min(2, bw / 2)} /> : null;
                    });
                  })}
                  {pickedM != null && <line className="pickline" x1={X(pickedM)} x2={X(pickedM)} y1={top - 6} y2={h - b} />}
                  {all.map((m, i) => (
                    <rect key={m} className="hit" x={X(i) - slot / 2} y={0} width={slot} height={h} onClick={() => setPickedM(pickedM === i ? null : i)}>
                      <title>{[monthName(m + "-01", lang), ...say(i).map(([, what, v]) => `${what} ${fmt(v, lang)}`)].join(", ")}</title>
                    </rect>
                  ))}
                </>
              );
            }}
          </Plot>
        </div>
        <div className="legend"><span><i className="k-walk" />{t("hist.walk")}</span><span><i className="k-run" />{t("hist.run")}</span><span><i className="k-bike" />{t("hist.bike")}</span></div>
      </>
    );
  };

  return (
    <>
      {weights.length >= 2 && <section className="block"><Head title={t("hist.weight")} help={t("hist.weightHelp")} />{wChart()}</section>}
      {months.length > 0 && <section className="block"><Head title={t("hist.activity")} help={t("hist.activityHelp")} />{aChart()}</section>}
    </>
  );
}
