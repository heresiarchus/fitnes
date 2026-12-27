import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../i18n";
import { addDays, ddmm, iso, parseIso } from "../lib/date";
import { hmin } from "../lib/format";
import { clockOf, hourLines, nights, usualBed } from "../lib/nights";
import type { DaysMap } from "../lib/types";
import { Head } from "./Head";
import { Plot } from "./Plot";

/** Half of the pop-up's width, to keep it inside the card. */
const POP = 82;

/** Not how long but when: each night from going to bed (top) to waking up (bottom). */
export function SleepRibbon({ days, dates }: { days: DaysMap; dates: string[] }) {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [picked, setPicked] = useState<string | null>(null);
  const r = nights(days, dates);
  useEffect(() => setPicked(null), [r?.from, r?.to]);
  if (!r) return null;
  const bed = usualBed(r.list), lines = hourLines(r.list), hit = r.list.find((x) => x.date === picked);
  // Later is lower: the axis runs down, so times go in with a minus.
  const scale = { lo: -lines[lines.length - 1], hi: -lines[0], ticks: lines.map((v) => -v) };
  const dayName = (d: string) => parseIso(d).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
  return (
    <section className="block ribbon" data-c="moon">
      <Head title={t("rib.title")} help={t("rib.help")} sub={t("rib.sub", { from: ddmm(r.from), to: ddmm(r.to), n: r.list.length })} />
      <div className="mchart">
        <Plot n={r.n} scale={scale} axisText={(v) => clockOf(-v)} top={8} name={r.list.map((x) => `${ddmm(x.date)}: ${clockOf(x.bed)}–${clockOf(x.up)}`).join("; ")} onBlank={() => setPicked(null)}
          labels={Array.from({ length: r.n }, (_, i) => ({ i, text: ddmm(iso(addDays(parseIso(r.from), i))) }))}
          over={(f) => hit && (
            <div className="mpop" role="dialog" aria-label={dayName(hit.date)} style={{ left: Math.min(f.w - POP, Math.max(POP, f.X(hit.i))) }}>
              <span>{dayName(hit.date)}</span>
              <b>{clockOf(hit.bed)}–{clockOf(hit.up)}</b>
              <small>{t("rib.slept", { v: hmin(hit.min) })}</small>
              <button type="button" className="compact primary" onClick={() => nav(`/log?date=${hit.date}`)}>{t("an.open.day")}</button>
            </div>
          )}>
          {({ X, Y, slot, l, w, r: right, h }) => {
            const bw = Math.max(4, Math.min(16, slot * 0.7));
            return (
              <>
                {bed != null && <line className="usual" x1={l} x2={w - right} y1={Y(-bed)} y2={Y(-bed)} />}
                {r.list.map((x) => <rect key={x.date} className={"night" + (x.short ? " short" : "") + (picked === x.date ? " on" : "")} x={X(x.i) - bw / 2} y={Y(-x.bed)} width={bw} height={Math.max(2, Y(-x.up) - Y(-x.bed))} rx={bw / 2} />)}
                {r.list.map((x) => <rect key={"hit" + x.date} className="hit" x={X(x.i) - slot / 2} y={0} width={slot} height={h} onClick={() => setPicked(picked === x.date ? null : x.date)} />)}
              </>
            );
          }}
        </Plot>
      </div>
      <p className="mlegend">
        <span><i className="lg-night" />{t("rib.long")}</span>
        {r.list.some((x) => x.short) && <span><i className="lg-night short" />{t("rib.short")}</span>}
        {bed != null && <span><i className="lg-usual" />{t("rib.usual", { v: clockOf(bed) })}</span>}
      </p>
    </section>
  );
}
