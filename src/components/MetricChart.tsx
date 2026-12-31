import { type ReactNode, useId } from "react";
import type { Bucket } from "../lib/analytics";
import { axis, LEAD, type NotePlaced, placeNotes } from "../lib/chart";
import { type Frame, Plot } from "./Plot";

export interface ChartProps {
  buckets: Bucket[];
  kind: "bar" | "line";
  /** A second line (diastolic pressure) drawn in the same scale. */
  second?: Bucket[];
  /** Smoothed line aligned with the buckets (7-day average or trend weight). */
  smooth?: (number | null)[];
  goal?: number | null;
  /** Events per bucket, shown as stars: 1–2 ★, 3–4 ★★, 5+ ★★★. */
  events?: number[];
  /** Captions by hand over the picture, the most telling first; as many are drawn as fit. */
  notes?: { /** The buckets it can point at, the best first. */ at: number[]; text: string }[];
  hue: [string, string];
  label: (b: Bucket) => string;
  tick: (b: Bucket) => string;
  picked: number | null;
  onPick: (i: number | null) => void;
  zeroBase: boolean;
  /** Smallest span of the value axis, so that tiny changes don't look dramatic. */
  minSpan?: number;
  /** Break the line after this many empty buckets; otherwise it joins across them. */
  breakAfter?: number;
  /** Words for the value axis; numbers by default. */
  axisText?: (v: number) => string;
  /** What the window over the picked bucket says. */
  pop?: (b: Bucket, i: number) => ReactNode;
}

/** The row the captions stand in, above everything else. */
const ROW = 22;

export const stars = (n: number) => (n <= 0 ? "" : n <= 2 ? "★" : n <= 4 ? "★★" : "★★★");

/** Half of the pop-up's width, to keep it inside the card. */
const POP = 82;

/** Bars or a line over day / week / month buckets. Tap a bar or point to pick it. */
export function MetricChart({ buckets, kind, second, smooth, goal, events, notes = [], hue, label, tick, picked, onPick, zeroBase, minSpan, breakAfter, axisText, pop }: ChartProps) {
  const id = useId();
  const n = buckets.length;
  const real = (vs: (number | null | undefined)[]) => vs.filter((v): v is number => v != null);
  const scale = axis([...real(buckets.map((b) => b.v)), ...real((second ?? []).map((b) => b.v)), ...real(smooth ?? []), ...(goal != null ? [goal] : [])], { zero: zeroBase, min: minSpan });
  const { lo } = scale;
  // Lines join across days without data (pressure and weight aren't measured daily); dots show the real days.
  const path = (vs: (number | null)[], { X, Y }: Frame) => {
    let d = "", last = -1;
    vs.forEach((v, i) => {
      if (v == null) return;
      d += `${last < 0 || (breakAfter != null && i - last > breakAfter) ? "M" : "L"}${X(i).toFixed(1)} ${Y(v).toFixed(1)} `;
      last = i;
    });
    return d;
  };
  const starred = events?.some((c) => c > 0) ? 26 : 12;
  const placed = ({ l, w, X }: Pick<Frame, "l" | "w" | "X">): NotePlaced[] => placeNotes(notes.map((x) => ({ text: x.text, xs: x.at.map(X) })), l, w - 2);
  /** The rows of captions push the picture down; without any there is nothing above it. */
  const rows = (ps: NotePlaced[]) => ROW * (ps.length ? Math.max(...ps.map((p) => p.row)) + 1 : 0);
  const has = picked != null && buckets[picked];

  return (
    <div className="mchart">
      <Plot n={n} scale={scale} axisText={axisText} labels={buckets.map((b, i) => ({ i, text: tick(b) })).filter((x) => x.text)} top={(f) => starred + rows(placed(f))} name={[buckets.map(label).join("; "), ...notes.slice(0, 3).map((x) => `${x.text}: ${label(buckets[x.at[0]])}`)].join(". ")} onBlank={() => onPick(null)}
        over={(f) => has && pop && <div className="mpop" role="dialog" aria-label={label(buckets[picked!])} style={{ left: Math.min(f.w - POP, Math.max(POP, f.X(picked!))) }}>{pop(buckets[picked!], picked!)}</div>}>
        {(f) => {
          const { X, Y, slot } = f;
          const bw = Math.max(2, Math.min(24, slot * 0.68));
          const ps = placed(f), up = rows(ps);
          const dot = slot < 5 ? 1.5 : 3;
          return (
            <>
              <defs>
                <linearGradient id={id + "g"} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hue[0]} /><stop offset="1" stopColor={hue[1]} /></linearGradient>
                <linearGradient id={id + "a"} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={hue[1]} stopOpacity="0.22" /><stop offset="1" stopColor={hue[1]} stopOpacity="0" /></linearGradient>
              </defs>
              {goal != null && <line className="goal" x1={f.l} x2={f.w - f.r} y1={Y(goal)} y2={Y(goal)} />}
              {kind === "bar" && buckets.map((b, i) => b.v == null
                ? <rect key={b.key} className="gap" x={X(i) - bw / 2} y={Y(lo) - 3} width={bw} height={3} rx={1.5} />
                : <rect key={b.key} className={"mbar" + (picked === i ? " on" : "")} x={X(i) - bw / 2} y={Y(b.v)} width={bw} height={Math.max(1, Y(lo) - Y(b.v))} rx={Math.min(5, bw / 2)} style={{ fill: `url(#${id}g)`, animationDelay: `${Math.min(i, 40) * 12}ms` }} />)}
              {kind === "line" && (() => {
                const pts = buckets.map((b) => b.v);
                const first = pts.findIndex((v) => v != null), last = pts.reduce<number>((a, v, i) => (v != null ? i : a), -1);
                const line = path(pts, f);
                return (
                  <>
                    {first >= 0 && !smooth && !second && breakAfter == null && <path d={`${line} L${X(last)} ${Y(lo)} L${X(first)} ${Y(lo)} Z`} style={{ fill: `url(#${id}a)` }} className="marea" />}
                    {second && <path className="mline second" d={path(second.map((b) => b.v), f)} style={{ stroke: hue[0] }} />}
                    <path className={"mline" + (smooth ? " thin" : "")} d={line} style={{ stroke: hue[1] }} />
                    {buckets.map((b, i) => (b.v == null ? null : <circle key={b.key} className={"mdot" + (picked === i ? " on" : "")} cx={X(i)} cy={Y(b.v)} r={picked === i ? 5 : dot} style={{ stroke: hue[1] }} />))}
                  </>
                );
              })()}
              {smooth && <path className="msmooth" d={path(smooth, f)} style={{ stroke: hue[1] }} />}
              {events?.map((c, i) => (c > 0 ? <text key={"s" + i} className="mstar" x={X(i)} y={up + 14} textAnchor="middle">{slot < 12 ? "★" : stars(c)}</text> : null))}
              {ps.map(({ note, k, x, side, row }) => {
                const i = notes[note].at[k], s = side === "right" ? 1 : -1, v = buckets[i].v, y = up - ROW * (row + 1);
                // The line ends just above its bar or point; a star already stands there for an event.
                const end = events?.[i] ? up + 1 : Math.max(up + 2, (v == null ? Y(lo) - 3 : Math.min(Y(v), smooth?.[i] != null ? Y(smooth[i]!) : Infinity)) - 7);
                return <g key={note} className="mnote"><path d={`M${x + s * (LEAD - 3)} ${y + 10}Q${x} ${y + 11} ${x} ${y + ROW}V${end}`} /><text x={x + s * LEAD} y={y + 15} textAnchor={s > 0 ? "start" : "end"}>{notes[note].text}</text></g>;
              })}
              {has && <line className="pickline" x1={X(picked!)} x2={X(picked!)} y1={f.t - 6} y2={f.h - f.b} />}
              {buckets.map((b, i) => (
                <rect key={"hit" + b.key} className="hit" x={X(i) - slot / 2} y={0} width={slot} height={f.h} onClick={() => onPick(picked === i ? null : i)}>
                  <title>{label(b)}</title>
                </rect>
              ))}
            </>
          );
        }}
      </Plot>
    </div>
  );
}
