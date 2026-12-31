import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

interface Props {
  label: string;
  items: { v: string; text: ReactNode }[];
  /** The answer given ("" for none), or several of them. */
  value: string | string[];
  onPick: (v: string) => void;
  /** Numbers side by side, words in one strip, or options that take as many rows as they need. */
  as?: "scale" | "strip" | "wrap";
}

/** Answers of the record: the one given is circled with a pen. (Switches of the app itself are plain `.seg`.) */
export function Answers({ label, items, value, onPick, as = "strip" }: Props) {
  // The pen moves only after a tap; what was answered before is already circled when the page opens.
  const [live, setLive] = useState(false);
  const many = Array.isArray(value), chip = as === "strip" ? "" : "chip ";
  return (
    <div className={`answers ${as === "scale" ? "chips" : as === "strip" ? "seg full" : "choice-row"}`} role={many ? "group" : "radiogroup"} aria-label={label}
      style={as === "scale" ? { gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` } : undefined}>
      {items.map(({ v, text }) => {
        const on = many ? value.includes(v) : value === v;
        return (
          <button key={v} type="button" {...(many ? { "aria-pressed": on } : { role: "radio", "aria-checked": on })} className={chip + (on ? "on" : "")} onClick={() => { setLive(true); onPick(v); }}>
            {text}{on && <Pen seed={v} live={live} />}
          </button>
        );
      })}
    </div>
  );
}

/** A quick turn of the pen round a button, drawn at the size the button has, so the line is even. */
function Pen({ seed, live }: { seed: string; live: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const [d, setD] = useState("");
  useLayoutEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const draw = () => setD(loop(box.clientWidth, box.clientHeight, [...seed].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7) >>> 0));
    draw();
    const seen = new ResizeObserver(draw);
    seen.observe(box);
    return () => seen.disconnect();
  }, [seed]);
  return <svg ref={ref} className={"pen" + (live ? " live" : "")} aria-hidden="true"><path d={d} pathLength="1" /></svg>;
}

/** One turn and a bit more, starting at the upper left and never quite meeting itself. Each answer has its own hand. */
export function loop(w: number, h: number, seed: number): string {
  if (!w || !h) return "";
  const rx = Math.min(w / 2 - 1, Math.max(h * 0.62, w / 2 - 3)), ry = Math.min(h / 2 - 1, rx * 1.12), n = 15;
  const r = (k: number) => Math.sin(seed * 0.37 + k * 2.1); // -1…1
  const p = Array.from({ length: n }, (_, i) => {
    const a = -2.35 + r(1) * 0.25 + (i / (n - 1)) * Math.PI * 2.24, k = 0.97 + r(i + 2) * 0.025 - (i < 2 ? 0.05 : 0) + (i > n - 4 ? 0.05 : 0);
    // Round a word it is squarer than an oval, or the corners of the letters would touch it.
    const q = rx > ry * 1.5 ? 0.72 : 1, wide = (z: number) => Math.sign(z) * Math.abs(z) ** q;
    return [w / 2 + wide(Math.cos(a)) * rx * k, h / 2 + wide(Math.sin(a)) * ry * k + Math.cos(a) * r(3) * 1.5];
  });
  const f = (x: number) => x.toFixed(1);
  return p.slice(1).reduce((s, [x, y], i) => {
    const a = p[i - 1] ?? p[i], b = p[i], c = [x, y], e = p[i + 2] ?? c;
    return `${s}C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(x - (e[0] - b[0]) / 6)} ${f(y - (e[1] - b[1]) / 6)} ${f(x)} ${f(y)}`;
  }, `M${f(p[0][0])} ${f(p[0][1])}`);
}
