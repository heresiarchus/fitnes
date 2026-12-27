import { type MessageKey, useI18n } from "../i18n";
import { fmt, fmtInt, hmin } from "../lib/format";
import { periodDates, type PeriodRow, periodRows, type RowId } from "../lib/rows";
import { periodStats } from "../lib/stats";
import type { DaysMap, Settings } from "../lib/types";

const HUE: Record<RowId, string> = { weight: "weight", steps: "steps", sleep: "moon", walk: "move", strength: "strength", pulse: "heart", pain: "pain", logged: "table" };

/** A period in rows: the measure, its line over the last eight weeks or months, the number and the change. */
export function SparkRows({ days, settings, kind, offset }: { days: DaysMap; settings: Settings; kind: "week" | "month"; offset: number }) {
  const { t, lang } = useI18n();
  const rows = periodRows(days, settings, kind, offset);
  const s = periodStats(days, periodDates(kind, offset));
  if (!rows.length) return <p className="empty">{t("rows.empty")}</p>;

  const show = (id: RowId, v: number) => (id === "weight" ? fmt(v, lang) : id === "sleep" ? hmin(v) : fmtInt(v, lang));
  const change = (r: PeriodRow) => {
    if (r.delta == null) return "";
    const prev = r.value! - r.delta;
    if (r.id === "steps" && !prev) return "";
    // The sign follows the number as it is shown: a change that rounds to nothing is "±0".
    const dec = r.id === "weight" ? 1 : 0, d = Number((r.id === "steps" ? (r.delta / prev) * 100 : r.delta).toFixed(dec));
    const text = `${d > 0 ? "+" : d < 0 ? "−" : "±"}${fmt(Math.abs(d), lang, dec)}`;
    return r.id === "steps" ? text + "%" : r.id === "sleep" ? `${text} ${t("common.min")}` : text;
  };
  /** What the number rests on; nothing the old tiles said is lost. */
  const note = (r: PeriodRow) => {
    const parts: string[] = [];
    if (r.id === "weight") { if (r.n) parts.push(t("stat.weighIns", { n: r.n })); if (kind === "month" && r.n > 1) parts.push(t("stat.weightRange", { min: fmt(s.minWeight, lang), max: fmt(s.maxWeight, lang) })); }
    if (r.id === "steps" && r.n) { parts.push(t("stat.stepDays", { n: r.n })); if (kind === "month") parts.push(`${t("stat.totalSteps").toLowerCase()} ${fmtInt(s.totalSteps, lang)}`); }
    if (r.id === "sleep" && r.n) parts.push(t("rows.nights", { n: r.n }));
    if (r.id === "pulse" && r.n) parts.push(t("rows.days", { n: r.n }));
    if (r.target) { const [a, b] = r.target; parts.push(t(r.id === "walk" ? "rows.targetMin" : "rows.targetTimes", { t: a === b ? a : `${a}–${b}` })); }
    if (r.id === "walk" && s.walkMod > 0) parts.push(t("stat.walkModerate", { n: s.walkMod }));
    if (r.id === "pain") parts.push((["foot", "back", "shoulder"] as const).filter((k) => s.painMax[k] != null).map((k) => `${t(`rows.pain.${k}` as MessageKey)} ${s.painMax[k]}`).join(", "));
    if (r.id === "logged") parts.push(t("rows.ofDays", { n: r.n }));
    return parts.filter(Boolean).join(" · ");
  };

  return (
    <div className="srows">
      {rows.map((r) => {
        const sub = note(r);
        return (
          <div className={"srow" + (r.target && r.value != null && r.value >= r.target[0] ? " met" : "")} key={r.id} data-c={HUE[r.id]}>
            <span>{t(`rows.${r.id}` as MessageKey)}</span>
            <Spark v={r.past} />
            <b>{r.value == null ? "—" : show(r.id, r.value)}</b>
            <em className={r.tone ?? ""}>{change(r)}</em>
            {sub && <small>{sub}</small>}
          </div>
        );
      })}
      <p className="srows-note">{t(kind === "week" ? "rows.noteWeek" : "rows.noteMonth")}</p>
    </div>
  );
}

const W = 72, H = 26;

/** Eight points in a line; a period without data is a break, and the dot is the period on the screen. */
function Spark({ v }: { v: (number | null)[] }) {
  const has = v.filter((x): x is number => x != null);
  if (!has.length) return <svg className="spk" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" />;
  const lo = Math.min(...has), hi = Math.max(...has);
  const x = (i: number) => 5 + (i * (W - 10)) / (v.length - 1), y = (n: number) => (hi === lo ? H / 2 : H - 5 - ((n - lo) / (hi - lo)) * (H - 10));
  let d = "";
  v.forEach((n, i) => { if (n != null) d += `${i && v[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)} ${y(n).toFixed(1)}`; });
  const last = v[v.length - 1];
  return (
    <svg className="spk" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={d} />
      {v.map((n, i) => n != null && i < v.length - 1 && v[i - 1] == null && v[i + 1] == null && <circle key={i} className="lone" cx={x(i)} cy={y(n)} r="2" />)}
      {last != null && <circle cx={x(v.length - 1)} cy={y(last)} r="3.500" />}
    </svg>
  );
}
