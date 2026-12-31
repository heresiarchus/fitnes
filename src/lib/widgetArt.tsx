import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Figure, REACH, TURNS } from "../components/Figure";
import { ART } from "../components/Seasons";
import type { DayPhase } from "./date";
import { LIGHTS_FROM, LIGHTS_TILL, type Pose, type Season, seasonOf } from "./scene";
import { inAir, inFront, onHill, type Place, type SeasonArt } from "./seasons";

/**
 * The app's drawings and colours for the widgets on the phone and in GNOME, which can show neither
 * SVG nor CSS. Everything is taken from the same components and the same stylesheet the app itself
 * uses, so a change there reaches the widgets by itself: `widgetArt.test.ts` writes the result to
 * android/app/src/main/res/raw/scene.json (`npx vitest run --update`). Not part of the app's own code.
 */

/** One shape: outline (M, L, C, Z in absolute units), fill, stroke ("" for none), stroke width, opacity. */
export type Shape = [d: string, fill: string, stroke: string, width: number, opacity: number];
type Matrix = [number, number, number, number, number, number];
type Point = [number, number];

const r2 = (n: number) => String(Math.round(n * 100) / 100 || 0);
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

function matrix(text = ""): Matrix {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of text.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const [a, b, c] = args.split(/[\s,]+/).map(Number);
    if (name === "translate") m = times(m, [1, 0, 0, 1, a, b ?? 0]);
    else if (name === "scale") m = times(m, [a, 0, 0, b ?? a, 0, 0]);
    else if (name === "rotate") { const t = (a * Math.PI) / 180, k: Matrix = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]; m = times(times(times(m, [1, 0, 0, 1, b ?? 0, c ?? 0]), k), [1, 0, 0, 1, -(b ?? 0), -(c ?? 0)]); }
    else throw new Error("unknown transform " + name);
  }
  return m;
}

/** An arc as curves of at most a quarter turn (the SVG specification, F.6). */
function arc([x1, y1]: Point, rx: number, ry: number, turn: number, large: number, sweep: number, [x2, y2]: Point): number[][] {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [[x1, y1, x2, y2, x2, y2]];
  const f = (turn * Math.PI) / 180, cos = Math.cos(f), sin = Math.sin(f), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const u = cos * dx + sin * dy, v = -sin * dx + cos * dy, l = (u / rx) ** 2 + (v / ry) ** 2;
  if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * v * v - ry * ry * u * u) / (rx * rx * v * v + ry * ry * u * u)));
  const cu = (k * rx * v) / ry, cv = (-k * ry * u) / rx, cx = cos * cu - sin * cv + (x1 + x2) / 2, cy = sin * cu + cos * cv + (y1 + y2) / 2;
  const a = Math.atan2((v - cv) / ry, (u - cu) / rx);
  let d = Math.atan2((-v - cv) / ry, (-u - cu) / rx) - a;
  if (sweep && d < 0) d += 2 * Math.PI; else if (!sweep && d > 0) d -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 2) - 1e-6)), t = (4 / 3) * Math.tan(d / n / 4);
  const at = (e: number, f2: number): Point => [cx + rx * e * cos - ry * f2 * sin, cy + rx * e * sin + ry * f2 * cos];
  return Array.from({ length: n }, (_, i) => {
    const p = a + (d * i) / n, q = a + (d * (i + 1)) / n;
    return [...at(Math.cos(p) - t * Math.sin(p), Math.sin(p) + t * Math.cos(p)), ...at(Math.cos(q) + t * Math.sin(q), Math.sin(q) - t * Math.cos(q)), ...at(Math.cos(q), Math.sin(q))];
  });
}

/** Any SVG outline with only M, L, C and Z left in it, moved by `m`. */
export function outline(d: string, m: Matrix = [1, 0, 0, 1, 0, 0]): string {
  const words = d.match(/[a-zA-Z]|-?(?:\d+\.\d*|\.\d+|\d+)/g) ?? [], out: string[] = [];
  const put = (c: string, ...p: number[]) => { out.push(c); for (let i = 0; i < p.length; i += 2) out.push(r2(m[0] * p[i] + m[2] * p[i + 1] + m[4]), r2(m[1] * p[i] + m[3] * p[i + 1] + m[5])); };
  let i = 0, c = "", x = 0, y = 0, sx = 0, sy = 0, ctrl: Point | null = null, last = "";
  const num = () => Number(words[i++]);
  while (i < words.length) {
    if (/[a-zA-Z]/.test(words[i])) c = words[i++]; else if (c === "M") c = "L"; else if (c === "m") c = "l";
    const rel = c === c.toLowerCase(), C = c.toUpperCase(), X = () => num() + (rel ? x : 0), Y = () => num() + (rel ? y : 0);
    if (C === "Z") { put("Z"); [x, y] = [sx, sy]; } else if (C === "M" || C === "L") { const a = X(), b = Y(); [x, y] = [a, b]; if (C === "M") [sx, sy] = [x, y]; put(C, x, y); }
    else if (C === "H") { x = X(); put("L", x, y); } else if (C === "V") { y = Y(); put("L", x, y); }
    else if (C === "C" || C === "S") {
      const [a, b] = C === "S" ? (last === "C" && ctrl ? [2 * x - ctrl[0], 2 * y - ctrl[1]] : [x, y]) : [X(), Y()], e: Point = [X(), Y()], n: Point = [X(), Y()];
      put("C", a, b, ...e, ...n); ctrl = e; [x, y] = n; last = "C"; continue;
    } else if (C === "Q") { const q: Point = [X(), Y()], n: Point = [X(), Y()]; put("C", x + (2 / 3) * (q[0] - x), y + (2 / 3) * (q[1] - y), n[0] + (2 / 3) * (q[0] - n[0]), n[1] + (2 / 3) * (q[1] - n[1]), ...n); [x, y] = n; }
    else if (C === "A") { const rx = num(), ry = num(), t = num(), l = num(), s = num(), n: Point = [X(), Y()]; for (const k of arc([x, y], rx, ry, t, l, s, n)) put("C", ...k); [x, y] = n; }
    else throw new Error(`unknown command ${c} in ${d}`);
    last = C;
  }
  return out.join(" ");
}

const oval = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`;
const box = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;

/**
 * The name a colour goes by: `#rrggbb` is itself, `coat` a colour of the day (see `skyColours`),
 * `her.coat` the same for the second person, `~#rrggbb` one that fades into the ground at dusk.
 */
function colour(v: string | undefined, her: boolean): string {
  if (!v || v === "none") return "";
  if (v.startsWith("#")) return "#" + (v.length === 4 ? [...v.slice(1)].map((c) => c + c).join("") : v.slice(1)).toLowerCase();
  const name = /^var\(--([\w-]+)\)$/.exec(v)?.[1];
  if (name) return her && (name === "coat" || name === "hat") ? "her." + name : name;
  const dusk = /^color-mix\(in oklab, var\(--h3\) var\(--dim\), (#\w+)\)$/.exec(v)?.[1];
  if (dusk) return "~" + dusk;
  throw new Error("unknown colour " + v);
}

interface Pen { m: Matrix; fill?: string; stroke?: string; width: number; opacity: number; her: boolean }

/** What a component draws, as plain shapes in the order they are painted. */
export function shapes(node: ReactNode): Shape[] {
  const out: Shape[] = [], stack: Pen[] = [{ m: [1, 0, 0, 1, 0, 0], width: 1, opacity: 1, her: false }];
  for (const [, close, tag, rest, empty] of renderToStaticMarkup(<svg>{node}</svg>).matchAll(/<(\/?)(\w+)([^>]*?)(\/?)>/g)) {
    if (close) { stack.pop(); continue; }
    const a = Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]])), up = stack[stack.length - 1], n = (k: string) => Number(a[k] ?? 0);
    const pen: Pen = {
      m: times(up.m, matrix(a.transform)), her: up.her || /\bher\b/.test(a.class ?? ""), opacity: up.opacity * Number(a.opacity ?? 1),
      fill: /(?:^|;)fill:([^;]+)/.exec(a.style ?? "")?.[1] ?? a.fill ?? up.fill, stroke: a.stroke ?? up.stroke, width: Number(a["stroke-width"] ?? up.width),
    };
    if (!empty) stack.push(pen);
    const d = tag === "path" ? a.d : tag === "circle" ? oval(n("cx"), n("cy"), n("r"), n("r")) : tag === "ellipse" ? oval(n("cx"), n("cy"), n("rx"), n("ry")) : tag === "rect" ? box(n("x"), n("y"), n("width"), n("height"), n("rx")) : "";
    if (!d) { if (tag !== "g" && tag !== "svg") throw new Error("unknown element " + tag); continue; }
    const fill = colour(pen.fill, pen.her), stroke = colour(pen.stroke, pen.her);
    if (!fill && !stroke) throw new Error("nobody will see " + d);
    out.push([outline(d, pen.m), fill, stroke, stroke ? Number(r2(pen.width * Math.sqrt(Math.abs(pen.m[0] * pen.m[3] - pen.m[1] * pen.m[2])))) : 0, Number(r2(pen.opacity))]);
  }
  return out;
}

// Colours ----------------------------------------------------------------------------------------

type Rgb = [number, number, number, number];
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const lab = ([r, g, b]: Rgb) => {
  const [R, G, B] = [r, g, b].map((v) => lin(v / 255));
  const [l, m, s] = [0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B, 0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B, 0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B].map(Math.cbrt);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const rgb = ([L, a, b]: number[]): Rgb => {
  const [l, m, s] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  return [...[4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.round(Math.max(0, Math.min(1, gam(v))) * 255)), 255] as Rgb;
};

function parse(v: string): Rgb {
  if (v === "transparent") return [0, 0, 0, 0];
  if (v.startsWith("#")) { const h = v.length === 4 ? [...v.slice(1)].map((c) => c + c).join("") : v.slice(1); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(255) as Rgb; }
  const n = /^rgb\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(v);
  if (n) return [Number(n[1]), Number(n[2]), Number(n[3]), Math.round(Number(n[4] ?? 1) * 255)];
  const mix = /^color-mix\(in oklab, (.+?) ([\d.]+)%, (.+)\)$/.exec(v);
  if (!mix) throw new Error("unknown colour " + v);
  const k = Number(mix[2]) / 100, a = lab(parse(mix[1])), b = lab(parse(mix[3]));
  return rgb(a.map((x, i) => x * k + b[i] * (1 - k)));
}
const light = ([r, g, b]: Rgb) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
const contrast = (a: Rgb, b: Rgb) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** aarrggbb */
const hex = (v: string) => { const [r, g, b, a] = parse(v); return [a, r, g, b].map((n) => n.toString(16).padStart(2, "0")).join(""); };

interface Rule { selectors: string[][]; vars: [string, string][] }
/** The stylesheet's own properties, in order; what stands inside @media is left out. */
function rules(css: string): Rule[] {
  const out: Rule[] = [], text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (let i = 0; i < text.length;) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    let depth = 1, end = open + 1;
    while (depth && end < text.length) { if (text[end] === "{") depth++; else if (text[end] === "}") depth--; end++; }
    const head = text.slice(i, open).trim(), vars = [...text.slice(open + 1, end - 1).matchAll(/(?:^|;)\s*--([\w-]+):\s*([^;]+)/g)].map((m): [string, string] => [m[1], m[2].trim()]);
    if (!head.startsWith("@") && vars.length) out.push({ selectors: head.split(/,(?![^(]*\))/).map((s) => s.trim().split(/\s+(?![^(]*\))/)), vars });
    i = end;
  }
  return out;
}

const PART = /:not\((.*?)\)$|:is\((.*?)\)|:root|\.[\w-]+|\[[^\]]+\]/g;
/** How strongly a simple selector fits an element described by its marks; 0 when it doesn't. */
function fits(selector: string, marks: Set<string>): number {
  let left = selector, points = 0;
  for (const [part, not, any] of selector.matchAll(PART)) {
    left = left.replace(part, "");
    if (not != null) { if (marks.has(not)) return 0; } else if (any != null) { if (!any.split(/,\s*/).some((x) => marks.has(x))) return 0; } else if (!marks.has(part)) return 0;
    points++;
  }
  return left ? 0 : points;
}

export type Theme = "light" | "dark";
const THEMES: Theme[] = ["light", "dark"], PHASES: DayPhase[] = ["morning", "day", "evening", "night"], SEASONS: Season[] = ["winter", "spring", "summer", "autumn"];

/** The value of every custom property on the innermost of these elements, each inside the one before it. */
function cascade(all: Rule[], elements: Set<string>[]): (name: string) => string {
  let known = new Map<string, string>();
  elements.forEach((_, depth) => {
    const own = new Map<string, { v: string; rank: number }>();
    all.forEach(({ selectors, vars }) => {
      let rank = 0;
      for (const parts of selectors) {
        let at = depth, points = fits(parts[parts.length - 1], elements[depth]);
        for (let i = parts.length - 2; points && i >= 0; i--) { let p = 0; while (!p && --at >= 0) p = fits(parts[i], elements[at]); points = p ? points + p : 0; }
        rank = Math.max(rank, points);
      }
      if (rank) for (const [name, v] of vars) if ((own.get(name)?.rank ?? 0) <= rank) own.set(name, { v, rank });
    });
    const outer = known, value = (name: string): string => {
      const v = own.get(name)?.v;
      if (v == null) { const from = outer.get(name); if (from == null) throw new Error(`--${name} is not set`); return from; }
      return v.replace(/var\(--([\w-]+)\)/g, (_m, n: string) => value(n));
    };
    known = new Map(outer);
    for (const name of own.keys()) try { known.set(name, value(name)); } catch { /* needs something that is set further in */ }
  });
  return (name) => { const v = known.get(name); if (v == null) throw new Error(`--${name} is not set`); return v; };
}

/** Colours of the picture itself and, as `nav…`, of the nearest hill, where the menu is in the app and the goals are in the widgets. */
const SKY = ["k1", "g0", "sun", "cl", "g1", "g2", "g3", "tr", "hi", "nav", "nav-ink", "nav-dim", "lamp", "flag"];

function skyColours(all: Rule[], theme: Theme, phase: DayPhase, season: Season, names: Set<string>): Record<string, string> {
  const chain = [new Set([":root", `[data-theme="${theme}"]`, `[data-scene="${phase}"]`]), new Set([".sky", `.sky-${phase}`, `.in-${season}`]), new Set([".land"])];
  const plain = cascade(all, chain), her = cascade(all, [...chain, new Set([".her"])]), birds = cascade(all, [...chain, new Set([".cranes"])]);
  const of = (n: string) => (n.startsWith("~") ? `color-mix(in oklab, ${plain("h3")} ${plain("dim")}, ${n.slice(1)})` : n.startsWith("her.") ? her(n.slice(4)) : n === "bird" ? birds(n) : plain(n));
  const out = Object.fromEntries([...names].sort().map((n) => [n, of(n)]));
  // In a widget the last words lie over the hills, in the app they don't: when it is dark the hills take as much of the sky's colour as makes the words readable.
  const hills = ["g1", "g2"].map((n) => [n, out[n]]);
  for (let k = 5; contrast(parse(out.hi), parse(out.g1)) < 4.5; k += 5) for (const [n, c] of hills) out[n] = `color-mix(in oklab, ${out.k1} ${k}%, ${c})`;
  return Object.fromEntries(Object.entries(out).map(([n, c]) => [n, hex(c)]));
}

// The file ---------------------------------------------------------------------------------------

const POSES: Pose[] = ["walk", "look", "wave", "sit", "stretch", "coffee", "strong", "ill", "duty", "fire", "sleep"];
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const row = (p: Place) => [p.art, r3(p.x), r3(p.y), r3(p.s), p.r ?? 0];

/** Everything the widgets need, from the app's stylesheet. */
export function widgetArt(css: string) {
  const all = rules(css), names = new Set(SKY), each = <K extends string, V>(keys: K[], f: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<K, V>;
  const keep = (list: Shape[]) => { for (const [, fill, stroke] of list) for (const c of [fill, stroke]) if (c && !c.startsWith("#")) names.add(c); return list; };
  const art = each(Object.keys(ART) as SeasonArt[], (k) => keep(shapes(ART[k])));
  // `met` is by the flag, `…+` whoever is beside them (painted first), `…Lit` throws light. The name of another figure means the same picture.
  const figures = each(SEASONS, (season) => {
    const out: Record<string, Shape[] | string> = {}, seen = new Map<string, string>();
    const add = (name: string, list: Shape[]) => { const key = JSON.stringify(list), same = seen.get(key); out[name] = same ?? keep(list); if (!same) seen.set(key, name); };
    for (const pose of [...POSES, "met" as const]) {
      const of = (o: { lit?: boolean; pair?: boolean }) => shapes(<Figure pose={pose === "met" ? "walk" : pose} met={pose === "met"} season={season} {...o} />);
      const plain = of({}), lit = of({ lit: true }), both = of({ pair: true });
      add(pose, plain);
      if (lit.length > plain.length) add(pose + "Lit", lit);
      if (both.length > plain.length) add(pose + "+", both.slice(0, both.length - plain.length));
    }
    return out;
  });
  const low = (list: (low: boolean) => Place[]) => ({ low: list(true).map(row), tall: list(false).map(row) });
  return {
    seasons: Array.from({ length: 12 }, (_, i) => seasonOf(`2026-${String(i + 1).padStart(2, "0")}-01`)),
    lights: [LIGHTS_FROM, LIGHTS_TILL],
    reach: { ...REACH, met: REACH.walk }, turns: [...TURNS],
    hill: each(SEASONS, (s) => low((l) => onHill(s, l))), hillLights: low((l) => onHill("winter", l, true)),
    front: each(SEASONS, (s) => inFront(s).map(row)),
    air: each(SEASONS, (s) => low((l) => inAir(s, l, false))), airNight: each(SEASONS, (s) => low((l) => inAir(s, l, true))),
    art, figures,
    colours: each(THEMES, (theme) => each(PHASES, (phase) => each(SEASONS, (season) => skyColours(all, theme, phase, season, names)))),
  };
}
export type WidgetArt = ReturnType<typeof widgetArt>;
