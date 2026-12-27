import type { Lang } from "./types";

/** A label character is about this wide at 12 px; labels keep this much air between them. */
export const CHAR = 7.7;
const GAP = 12;

export interface Scale { lo: number; hi: number; ticks: number[] }

/** Round axis values that cover the data; `min` is the smallest span worth showing. */
export function axis(values: number[], { zero = false, min = 0 }: { zero?: boolean; min?: number } = {}): Scale {
  if (!values.length) return { lo: 0, hi: 1, ticks: [0, 1] };
  let lo = zero ? 0 : Math.min(...values), hi = Math.max(...values);
  const pad = Math.max((hi - lo) * 0.08, (min - (hi - lo)) / 2) || 1;
  if (!zero) lo -= pad;
  hi += pad;
  const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) ticks.push(+v.toFixed(6));
  return { lo, hi, ticks };
}

/** Axis value: "7,5k", "130", "36,6". */
export function tickText(v: number, lang: Lang): string {
  const s = Math.abs(v) >= 1000 ? `${+(v / 1000).toFixed(1)}k` : String(+v.toFixed(1));
  return lang === "uk" ? s.replace(".", ",") : s;
}

export interface Label { x: number; text: string }
export type Placed = Label & { anchor: "start" | "middle" | "end" };

/** Every label, or every second, third… — as many as fit side by side, evenly spaced. */
export function fitLabels(labels: Label[], width: number): Placed[] {
  const place = (l: Label) => {
    const w = l.text.length * CHAR;
    const anchor = l.x - w / 2 < 0 ? "start" as const : l.x + w / 2 > width ? "end" as const : "middle" as const;
    const from = anchor === "start" ? l.x : anchor === "end" ? l.x - w : l.x - w / 2;
    return { ...l, anchor, from, to: from + w };
  };
  for (let step = 1; step <= labels.length; step++) {
    const some = labels.filter((_, i) => i % step === 0).map(place);
    if (some.every((l, i) => i === 0 || l.from >= some[i - 1].to + GAP)) return some.map(({ x, text, anchor }) => ({ x, text, anchor }));
  }
  return [];
}
