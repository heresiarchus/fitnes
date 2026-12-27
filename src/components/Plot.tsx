import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { CHAR, fitLabels, type Scale, tickText } from "../lib/chart";

/** Where things go inside a chart, in real pixels. */
export interface Frame { w: number; h: number; l: number; r: number; t: number; b: number; slot: number; X: (i: number) => number; Y: (v: number) => number }

/**
 * The frame every chart shares: grid, value axis and dates. It is drawn at the width it has on
 * the screen, so the labels stay 12 px on a phone instead of shrinking with the picture.
 */
export function Plot({ n, scale, labels, name, top = 14, right = 12, over, onBlank, children }: {
  /** Number of equal places along the bottom. */
  n: number;
  scale: Scale;
  labels: { i: number; text: string }[];
  name: string;
  top?: number; right?: number;
  /** Ordinary elements laid over the picture. */
  over?: (f: Frame) => ReactNode;
  onBlank?: () => void;
  children: (f: Frame) => ReactNode;
}) {
  const { lang } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setW(Math.round(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { lo, hi, ticks } = scale;
  const h = Math.round(Math.min(260, Math.max(200, w * 0.5)));
  const l = Math.ceil(Math.max(...ticks.map((v) => tickText(v, lang).length)) * CHAR) + 10, b = 26;
  const slot = (w - l - right) / Math.max(1, n);
  const f: Frame = { w, h, l, r: right, t: top, b, slot, X: (i) => l + slot * (i + 0.5), Y: (v) => top + ((h - top - b) * (hi - v)) / (hi - lo || 1) };
  return (
    <div className="plot" ref={box}>
      {w > 0 && (
        <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={name} onClick={onBlank && ((e) => { if (e.target === e.currentTarget) onBlank(); })}>
          {ticks.map((v) => (
            <g key={v}>
              <line className="grid" x1={l} x2={w - right} y1={f.Y(v)} y2={f.Y(v)} />
              <text className="axis" x={l - 8} y={f.Y(v) + 4} textAnchor="end">{tickText(v, lang)}</text>
            </g>
          ))}
          {fitLabels(labels.map((x) => ({ x: f.X(x.i), text: x.text })), w).map((x) => <text key={x.x} className="axis" x={x.x} y={h - 7} textAnchor={x.anchor}>{x.text}</text>)}
          {children(f)}
        </svg>
      )}
      {w > 0 && over?.(f)}
    </div>
  );
}
