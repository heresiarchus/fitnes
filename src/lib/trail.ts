/**
 * The landscape's geometry: a path climbs from the left edge to the flag, and a person stands
 * on it as far along as the share of the goal that is done. Everything is in real pixels.
 */
const round = (n: number) => Math.round(n * 10) / 10;

export interface Trail {
  /** Where the person stands at progress 0–1. */
  at: (p: number) => { x: number; y: number };
  flag: { x: number; y: number };
  /** The path walked so far (0–1), as an SVG path. */
  walked: (p: number) => string;
  ground: string;
  hills: [string, string];
  /** Height of the ground and of the nearer hill at `x`, for what grows there. */
  groundY: (x: number) => number;
  hillY: (x: number) => number;
}

const STEPS = 40;

export function trail(w: number, h: number, top = 0.42): Trail {
  const x0 = w * 0.07, x1 = w * 0.86;
  const y = (x: number) => { const k = x / w; return h * (0.945 - 0.25 * k) - h * 0.035 * Math.sin(k * 9); };
  const clamp = (p: number) => Math.max(0, Math.min(1, p));
  const at = (p: number) => { const x = x0 + (x1 - x0) * clamp(p); return { x: round(x), y: round(y(x)) }; };
  const edge = (f: (x: number) => number) => {
    let d = `M0 ${h}`;
    for (let x = 0; x < w; x += 8) d += `L${x} ${round(f(x))}`;
    return `${d}L${w} ${round(f(w))}L${w} ${h}Z`;
  };
  const hill = (base: number, amp: number, len: number, ph: number) =>
    (x: number) => h * base - amp * Math.sin(x / len + ph) - amp * 0.4 * Math.sin((x / len) * 2.3 + ph * 2);
  // Hills keep their proportions on a wide screen: the waves get longer, not more numerous.
  const far = hill(top + 0.2, h * 0.09, Math.max(w, 320) * 0.13, 1), near = hill(top + 0.3, h * 0.07, Math.max(w, 320) * 0.17, 3.4);
  return {
    at,
    flag: at(1),
    walked: (p) => {
      const end = clamp(p), n = Math.max(1, Math.ceil(end * STEPS));
      return Array.from({ length: n + 1 }, (_, i) => { const q = at((end * i) / n); return `${i ? "L" : "M"}${q.x} ${q.y}`; }).join("");
    },
    ground: edge(y),
    hills: [edge(far), edge(near)],
    groundY: (x) => round(y(x)),
    hillY: (x) => round(near(x)),
  };
}
