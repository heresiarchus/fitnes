import { memo, type ReactNode } from "react";
import type { Season } from "../lib/scene";
import type { Trail } from "../lib/trail";

/** A colour of something outside: it fades into the ground as it gets dark (`--dim`). */
const out = (c: string) => `color-mix(in oklab, var(--h3) var(--dim), ${c})`;

/** The same "random" places every time. */
function places(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const LIGHTS = [[-3, -9, "#ffd257"], [4, -11, "#ff6b5e"], [-1, -16, "#7fd0ff"], [3, -20, "#ffd257"], [-4, -20.5, "#ff6b5e"], [0, -26, "#7fd0ff"]] as const;
const Fir = ({ lights }: { lights?: boolean }) => (
  <>
    <path d="M-2 1h4v-7h-4z" fill="#5a4636" />
    <path d="M0-34-8-20h4l-7 9h5l-6 7h24l-6-7h5l-7-9h4z" fill="var(--fir)" />
    <path d="M0-34-8-20l5-2 3 2 3-2 5 2zM-11-11l6-3 5 3 5-3 6 3-7-9H-4z" fill="var(--snow)" />
    {lights && <>{LIGHTS.map(([x, y, c], i) => <circle key={i} className="star" cx={x} cy={y} r="1.500" style={{ fill: c, animationDelay: `${i * 0.4}s` }} />)}<path d="M0-40l1.500 3.500 3.800.300-2.900 2.500.9 3.700-3.300-2-3.300 2 .9-3.700-2.900-2.500 3.800-.300z" fill="#ffd257" /></>}
  </>
);
const Tree = ({ a, b }: { a: string; b: string }) => (
  <><path d="M-1.500 1h3v-15h-3z" fill="#5a3d33" /><circle cy="-22" r="11" fill={out(a)} /><circle cx="-8" cy="-17" r="7" fill={out(b)} /><circle cx="8" cy="-16" r="7" fill={out(a)} /></>
);
const Sunflower = () => (
  <>
    <path d="M0 1v-18M0-7c-4 0-6-2-7-5 4 0 6 2 7 5zM0-4c4 0 6-2 7-5-4 0-6 2-7 5z" stroke="var(--stem)" strokeWidth="2" fill="var(--stem)" />
    <g fill={out("#ffc21a")}>{[0, 45, 90, 135].map((r) => <ellipse key={r} cy="-22" rx="8" ry="2.800" transform={`rotate(${r} 0 -22)`} />)}</g><circle cy="-22" r="3.800" fill={out("#6d3a1a")} />
  </>
);
const Snowman = () => (
  <>
    <circle cy="-6" r="7.500" fill="var(--snow)" /><circle cy="-17" r="5.500" fill="var(--snow)" /><circle cy="-25.500" r="4" fill="var(--snow)" />
    <path d="M1-25.500l5.500 1-5.500 1z" fill="#ff8a3c" /><path d="M-5-19-10.500-23.500M5-19 10.500-23.500" stroke="#5a4636" strokeWidth="1.300" strokeLinecap="round" />
    <circle cx="-1.200" cy="-27" r=".7" fill="#33404d" /><circle cx="2" cy="-27" r=".7" fill="#33404d" /><circle cy="-18" r=".8" fill="#33404d" /><circle cy="-15" r=".8" fill="#33404d" />
  </>
);

/** `[share of the width, size, what]` for what stands on the nearer hill, behind the path. */
type Row = [x: number, size: number, what: ReactNode][];

/** What grows and stands: drawn between the nearer hill and the ground, never in the person's way. */
export function Plants({ season, t, w, h, lights, bare }: { season: Season; t: Trail; w: number; h: number; lights?: boolean; bare?: boolean }) {
  const low = h < 150, k = low ? 0.55 : 1;
  const rows: Record<Season, Row> = {
    winter: [[0.34, 0.8, <Fir />], [0.41, 1.15, <Fir lights={lights} />], [0.955, 0.95, <Fir />]],
    spring: [[0.33, 1, <Tree a="#ffc6d9" b="#ff9fbf" />], [0.42, 0.75, <Tree a="#ffe0ea" b="#ffb6cd" />], [0.955, 0.9, <Tree a="#ffc6d9" b="#ff9fbf" />]],
    summer: [[0.36, 0.95, <Tree a="#4f9d4a" b="#3d8a41" />], [0.955, 0.85, <Tree a="#4f9d4a" b="#3d8a41" />]],
    autumn: [[0.33, 1, <Tree a="#f4a63a" b="#e0702a" />], [0.42, 0.75, <Tree a="#f7c04a" b="#e98a2e" />], [0.955, 0.9, <Tree a="#e0702a" b="#f4a63a" />]],
  };
  return <g className="plants">{rows[season].filter(([x]) => !bare || x > 0.6).map(([x, size, what], i) => <g key={i} transform={`translate(${Math.round(x * w)} ${Math.min(t.hillY(x * w), t.groundY(x * w)) + 3}) scale(${size * k})`}>{what}</g>)}</g>;
}

/** In front of the path, where the ground is wide: only on the tall picture. */
export function Front({ season, t, w, h }: { season: Season; t: Trail; w: number; h: number }) {
  if (h < 150) return null;
  const at = (x: number, below: number, s: number, what: ReactNode, i: number) => <g key={i} transform={`translate(${Math.round(x * w)} ${t.groundY(x * w) + below}) scale(${s})`}>{what}</g>;
  if (season === "summer") return <g className="plants">{[[0.52, 34, 0.7], [0.6, 42, 0.95], [0.67, 38, 0.8], [0.74, 48, 1.05], [0.81, 42, 0.85], [0.88, 50, 1.05], [0.95, 44, 0.9]].map(([x, b, s], i) => at(x, b, s, <Sunflower />, i))}</g>;
  if (season === "winter") return <g className="plants">{at(0.72, 40, 1, <Snowman />, 0)}</g>;
  const r = places(season === "spring" ? 7 : 11), dots = season === "spring" ? ["#ffd1e0", "#fff3b0", "#ffffff"] : ["#f7c04a", "#e98a2e", "#c8502a"];
  return <g className="plants">{Array.from({ length: 16 }, (_, i) => { const x = 0.42 + r() * 0.56; return at(x, 14 + r() * 34, 1, season === "spring" ? <><path d="M0 0v5" stroke="var(--stem)" strokeWidth="1.400" /><circle r="2.200" fill={out(dots[i % 3])} /></> : <ellipse rx="3.600" ry="1.900" fill={out(dots[i % 3])} transform={`rotate(${Math.round(r() * 90)})`} />, i); })}</g>;
}

/** Snow, petals and leaves in the air, cranes on their way. */
export const Air = memo(function Air({ season, w, h, night, bare }: { season: Season; w: number; h: number; night: boolean; bare?: boolean }) {
  // On the left it starts below the words that lie over the sky.
  const low = h < 150, r = places(5), top = (x: number) => (x < 0.66 ? 0.6 : 0.36), fall = (n: number, draw: (i: number) => ReactNode) => (
    <g>{Array.from({ length: n }, (_, i) => { const x = bare ? 0.6 + r() * 0.4 : r(); return <g key={i} transform={`translate(${Math.round(x * w)} ${Math.round(h * (top(x) + r() * (0.94 - top(x))))}) scale(${low ? 0.75 : 1})`}><g className="flake" style={{ animationDelay: `${-(r() * 5).toFixed(1)}s` }}>{draw(i)}</g></g>; })}</g>
  );
  if (season === "winter") return fall(low ? 14 : 34, (i) => <circle r={1.1 + (i % 4) * 0.35} fill="#fff" />);
  if (season === "spring") return night ? null : fall(low ? 4 : 9, (i) => <ellipse rx="2.600" ry="1.500" fill={i % 2 ? "#ffc6d9" : "#ff9fbf"} transform={`rotate(${i * 37})`} />);
  if (season === "summer") return night ? <g>{Array.from({ length: low ? 3 : 7 }, (_, i) => <circle key={i} className="star" cx={Math.round((0.3 + r() * 0.65) * w)} cy={Math.round((0.62 + r() * 0.2) * h)} r="1.700" style={{ fill: "#ffe66b", animationDelay: `${i * 0.5}s` }} />)}</g> : null;
  // On a low strip the left half is for the words and the stamp.
  const x = low ? w * 0.7 : w * 0.45, y = low ? h * 0.2 : h * 0.58, s = low ? 0.6 : 0.95;
  return (
    <>
      {!night && <g className="cranes" transform={`translate(${Math.round(x)} ${Math.round(y)}) scale(${s})`}><g className="clouds" fill="none" stroke="var(--bird)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M40 0l8 5 8-4M22 8l8 5 8-4M24-10l8 5 8-4M4 16l8 5 8-4M8-20l8 5 8-4" /></g></g>}
      {fall(low ? 4 : 9, (i) => <ellipse rx="3.200" ry="1.700" fill={["#f7c04a", "#e98a2e", "#c8502a"][i % 3]} transform={`rotate(${i * 41})`} />)}
    </>
  );
});
