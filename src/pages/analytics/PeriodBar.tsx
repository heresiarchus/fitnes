import { useState } from "react";
import { MonthGrid } from "../../components/MonthGrid";
import { type MessageKey, useI18n } from "../../i18n";
import { ddmm, iso, parseIso } from "../../lib/date";
import { monthName } from "../../lib/format";
import type { Period, Span } from "../../lib/periods";
import type { PeriodState } from "./metrics";

/** Periods in the one row above the chart; a custom range opens from a link under it. */
const ROW_SPANS: Span[] = ["week", "month", "quarter", "year", "all"];

/** The one period row: week, month, 3 months, year, all; arrows step back; a custom range from a link. */
export function PeriodBar({ st, p, onChange }: { st: PeriodState; p: Period; onChange: (s: PeriodState) => void }) {
  const { t, lang } = useI18n();
  const loc = lang === "uk" ? "uk-UA" : "en-GB";
  const [rangeMonth, setRangeMonth] = useState(() => iso(new Date()).slice(0, 7) + "-01");
  const [rangeStart, setRangeStart] = useState<string | null>(null);
  const { span, offset, custom } = st;
  const label = span === "week" ? `${ddmm(p.from)}–${ddmm(p.to)}` : span === "month" ? monthName(p.from, lang)
    : span === "quarter" ? `${parseIso(p.from).toLocaleDateString(loc, { month: "short" })} – ${parseIso(p.to).toLocaleDateString(loc, { month: "short" })} ${p.to.slice(0, 4)}`
    : span === "year" ? p.from.slice(0, 4) : span === "all" ? t("an.allTime") : `${ddmm(p.from)}–${ddmm(p.to)}`;
  return (
    <section className="block mperiod">
      <div className="seg full spans" role="radiogroup" aria-label={t("an.period")}>
        {ROW_SPANS.map((s) => <button key={s} type="button" role="radio" aria-checked={span === s} className={span === s ? "on" : ""} onClick={() => onChange({ ...st, span: s, offset: 0 })}>{t(`an.span.${s}` as MessageKey)}</button>)}
      </div>
      {span === "custom" && (
        <div className="rangepick">
          <div className="pnav">
            <button type="button" aria-label={t("an.older")} onClick={() => setRangeMonth(iso(new Date(+rangeMonth.slice(0, 4), +rangeMonth.slice(5, 7) - 2, 1)))}>‹</button>
            <div className="pnav-mid"><h2>{monthName(rangeMonth, lang)}</h2></div>
            <button type="button" aria-label={t("an.newer")} onClick={() => setRangeMonth(iso(new Date(+rangeMonth.slice(0, 4), +rangeMonth.slice(5, 7), 1)))}>›</button>
          </div>
          <MonthGrid month={rangeMonth} lang={lang} disabled={(d) => d > iso(new Date())}
            render={(d) => {
              const a = rangeStart ?? custom.from, b = rangeStart ? rangeStart : custom.to;
              const lo = a < b ? a : b, hi = a < b ? b : a;
              return { className: d === lo || d === hi ? "r-end" : d > lo && d < hi ? "r-in" : "" };
            }}
            onPick={(d) => {
              if (!rangeStart) { setRangeStart(d); onChange({ ...st, custom: { from: d, to: d } }); return; }
              const [from, to] = d < rangeStart ? [d, rangeStart] : [rangeStart, d];
              setRangeStart(null); onChange({ span: "custom", offset: 0, custom: { from, to } });
            }} />
          <p className="status" style={{ margin: 0 }}>{rangeStart ? t("an.pickEnd") : t("an.rangeIs", { from: ddmm(custom.from), to: ddmm(custom.to) })}</p>
        </div>
      )}
      {span !== "all" && (
        <div className="pnav">
          <button type="button" aria-label={t("an.older")} onClick={() => onChange({ ...st, offset: offset + 1 })}>‹</button>
          <div className="pnav-mid"><h2>{label}</h2>{offset > 0 && <button type="button" className="link" onClick={() => onChange({ ...st, offset: 0 })}>{t("an.now")}</button>}</div>
          <button type="button" aria-label={t("an.newer")} disabled={offset === 0} onClick={() => onChange({ ...st, offset: offset - 1 })}>›</button>
        </div>
      )}
      {span !== "custom" && <button type="button" className="link range-link" onClick={() => onChange({ ...st, span: "custom", offset: 0 })}>{t("an.customRange")}</button>}
    </section>
  );
}
