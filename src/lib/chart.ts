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

/** A caption and the places it can point at, the best first. */
export interface NoteAt { xs: number[]; text: string }
/** Where it stands: over which of its places, on which side of its line, and in which row (0 is the lower one). */
export type NotePlaced = { note: number; k: number; x: number; side: "right" | "left"; row: 0 | 1 };
/** A letter of the handwritten captions; how far they stand from their line, and from each other. */
export const HAND = 8.6, LEAD = 11;

/**
 * The first `max` captions that fit over a chart without touching each other, the lines or the
 * edges: in one row while there is room, then in a second one above it.
 */
export function placeNotes(notes: NoteAt[], from: number, to: number, max = 3): NotePlaced[] {
  type Try = NotePlaced & { a: number; b: number };
  const fits = (p: Try, out: Try[]) => p.a >= from && p.b <= to && out.every((o) =>
    (p.b + LEAD <= o.a || p.a >= o.b + LEAD || p.row !== o.row)
    // A line comes down from the upper row through the lower one: it needs a free place there.
    && (p.row <= o.row || p.x < o.a - 5 || p.x > o.b + 5) && (o.row <= p.row || o.x < p.a - 5 || o.x > p.b + 5) && Math.abs(p.x - o.x) > 5);
  const ways = notes.map(({ xs, text }, note) => {
    const w = text.length * HAND + LEAD;
    return ([0, 1] as const).flatMap((row) => xs.flatMap((x, k) => (["right", "left"] as const).map((side): Try => ({ note, k, x, side, row, a: side === "right" ? x - 3 : x - w, b: side === "right" ? x + w : x + 3 }))));
  });
  // The first caption tries each of its places in turn, and the rest go where they can: whichever leaves room for most of them.
  let best: Try[] = [];
  for (const start of ways[0]?.filter((p) => p.row === 0 && fits(p, [])) ?? []) {
    const out = [start];
    for (const way of ways.slice(1)) { const p = out.length < max && way.find((q) => fits(q, out)); if (p) out.push(p); }
    if (out.length > best.length) best = out;
  }
  // The first one too wide for this chart leaves its place to the others.
  if (!best.length && notes.length > 1) return placeNotes(notes.slice(1), from, to, max).map((p) => ({ ...p, note: p.note + 1 }));
  return best.map(({ a: _, b: __, ...p }) => p);
}
