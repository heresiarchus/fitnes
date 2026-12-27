import { useEffect, useState } from "react";
import { updateSettings } from "../db";
import { useI18n } from "../i18n";
import { takeMark } from "../lib/cheer";
import { fmt } from "../lib/format";
import type { DaysMap, Settings } from "../lib/types";
import { currentWeight, startWeight, type WeightPath, weightPath } from "../lib/weightPath";
import { buzz } from "./Cheer";
import { Head } from "./Head";
import { useWidth } from "./useWidth";

const H = 150;

/** The way from the starting weight to the goal, with marks at −3, −5 and −10 %; both ends are set right here. */
export function WeightTrail({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const first = startWeight({}, days), start = startWeight(settings, days), now = currentWeight(days);
  const p = weightPath(start, settings.weightGoal, now);
  const [won, setWon] = useState(0);
  const reached = p?.reached ?? 0;
  useEffect(() => {
    if (start == null || !p) return;
    const m = takeMark(start, reached);
    if (m) { setWon(m); buzz(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, reached, !p]);
  const kg = (x: number) => fmt(x, lang), unit = t("common.kg");
  const say = now == null ? t("trail.noWeight") : !settings.weightGoal ? t("trail.noGoal") : !p ? t("trail.same")
    : p.left < 0.05 ? t("trail.there") : p.covered < 0 ? t("trail.back", { d: kg(-p.covered), left: kg(p.left) }) : t("trail.way", { d: kg(p.covered), all: kg(Math.abs(p.start - p.goal)), left: kg(p.left) });
  return (
    <section className="block wtrail" data-c="weight">
      <Head title={t("trail.title")} help={t("trail.help")} />
      {p && <Path p={p} now={kg(p.now)} label={say} won={won} />}
      {p && <div className="wtrail-ends"><span>{t("trail.start")} <b>{kg(p.start)}</b></span><span>{t("trail.goal")} <b>{kg(p.goal)}</b></span></div>}
      {won > 0 && <p className="wtrail-won" role="status">{t("trail.won", { p: won })}</p>}
      <p className="status" style={{ margin: 0 }}>{say}</p>
      <div className="fields two">
        <Kilos label={`${t("trail.startField")}, ${unit}`} value={settings.weightStart} ph={first == null ? "" : fmt(first, lang)} save={(x) => updateSettings({ weightStart: x })} />
        <Kilos label={t("an.t.goalWeight")} value={settings.weightGoal} ph={t("an.t.goalWeightPh")} save={(x) => updateSettings({ weightGoal: x })} />
      </div>
    </section>
  );
}

/** A weight that may be left empty. What isn't a weight is not saved: the field goes back to what it was. */
function Kilos({ label, value, ph, save }: { label: string; value: number | null | undefined; ph: string; save: (x: number | null) => Promise<unknown> }) {
  return (
    <label className="field"><span>{label}</span>
      <input key={value ?? "none"} type="number" inputMode="decimal" step="0.1" min="30" max="350" defaultValue={value ?? ""} placeholder={ph}
        onBlur={(e) => {
          const text = e.target.value.trim(), x = parseFloat(text.replace(",", "."));
          if (text !== "" && !(x >= 30 && x <= 350)) { e.target.value = value == null ? "" : String(value); return; }
          const next = text === "" ? null : x;
          if (next !== (value ?? null)) void save(next);
        }} />
    </label>
  );
}

function Path({ p, now, label, won }: { p: WeightPath; now: string; label: string; won: number }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const down = p.goal < p.start;
  const X = (k: number) => 22 + k * (w - 54);
  const Y = (k: number) => { const s = down ? k : 1 - k; return 44 + 62 * (s * s * (3 - 2 * s)) + 3.5 * Math.sin(k * 15); };
  const line = (a: number, b: number) => Array.from({ length: 41 }, (_, i) => a + ((b - a) * i) / 40).map((k, i) => `${i ? "L" : "M"}${X(k).toFixed(1)} ${Y(k).toFixed(1)}`).join("");
  const there = p.left < 0.05;
  // Names that would run into the previous one are left out; the mark itself stays.
  let last = -99;
  const marks = p.marks.map((m) => { const x = X(m.share), named = x - last >= 40 && X(1) - x >= 30; if (named) last = x; return { ...m, x, y: Y(m.share), named }; });
  const cx = X(p.share), cy = Y(p.share);
  return (
    <div className="wtrail-pic" ref={box}>
      {w > 0 && (
        <svg width={w} height={H} role="img" aria-label={label}>
          <path className="hill" d={`M0 ${H}V${Y(0)}L${line(0, 1).slice(1)}L${w} ${Y(1)}V${H}Z`} />
          <path className="ahead" d={line(0, 1)} />
          {p.share > 0 && <path className="done" d={line(0, p.share)} />}
          {marks.map((m) => (
            <g key={m.pct} className={m.done ? "mark done" : "mark"}>
              {won === m.pct && <Rays x={m.x} y={m.y} />}
              <circle cx={m.x} cy={m.y} r="6" />
              {m.named && <text x={m.x} y={m.y + 24} textAnchor="middle">−{m.pct}%</text>}
            </g>
          ))}
          <g transform={`translate(${X(1)} ${Y(1)})`}><line className="pole" y2="-32" /><path className={"cloth" + (there ? " up" : "")} d="M1-32 23-26 1-18Z" /></g>
          <circle className="me" cx={cx} cy={cy} r="9" />
          <text className="me-t" x={cx} y={cy - 17} textAnchor={cx < 40 ? "start" : cx > w - 60 ? "end" : "middle"} dx={cx < 40 ? -9 : cx > w - 60 ? -4 : 0}>{now}</text>
        </svg>
      )}
    </div>
  );
}

const Rays = ({ x, y }: { x: number; y: number }) => (
  <g className="burst-g" transform={`translate(${x} ${y})`}>{Array.from({ length: 10 }, (_, i) => <line key={i} transform={`rotate(${i * 36})`} y1="-11" y2="-20" pathLength="1" />)}</g>
);
