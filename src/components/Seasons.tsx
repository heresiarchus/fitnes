import { memo, type ReactNode } from "react";
import type { Season } from "../lib/scene";
import { inAir, inFront, LOW, onHill, type Place, type SeasonArt } from "../lib/seasons";
import type { Trail } from "../lib/trail";

/** A colour of something outside: it fades into the ground as it gets dark (`--dim`). */
const out = (c: string) => `color-mix(in oklab, var(--h3) var(--dim), ${c})`;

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
const Bud = ({ c }: { c: string }) => <><path d="M0 0v5" stroke="var(--stem)" strokeWidth="1.400" /><circle r="2.200" fill={out(c)} /></>;
const Leaf = ({ c }: { c: string }) => <ellipse rx="3.600" ry="1.900" fill={out(c)} />;

/** Every drawing with its foot (or its middle, in the air) at 0. */
export const ART: Record<SeasonArt, ReactNode> = {
  fir: <Fir />,
  firLights: <Fir lights />,
  snowman: (
    <>
      <circle cy="-6" r="7.500" fill="var(--snow)" /><circle cy="-17" r="5.500" fill="var(--snow)" /><circle cy="-25.500" r="4" fill="var(--snow)" />
      <path d="M1-25.500l5.500 1-5.500 1z" fill="#ff8a3c" /><path d="M-5-19-10.500-23.500M5-19 10.500-23.500" stroke="#5a4636" strokeWidth="1.300" strokeLinecap="round" />
      <circle cx="-1.200" cy="-27" r=".7" fill="#33404d" /><circle cx="2" cy="-27" r=".7" fill="#33404d" /><circle cy="-18" r=".8" fill="#33404d" /><circle cy="-15" r=".8" fill="#33404d" />
    </>
  ),
  sunflower: (
    <>
      <path d="M0 1v-18M0-7c-4 0-6-2-7-5 4 0 6 2 7 5zM0-4c4 0 6-2 7-5-4 0-6 2-7 5z" stroke="var(--stem)" strokeWidth="2" fill="var(--stem)" />
      <g fill={out("#ffc21a")}>{[0, 45, 90, 135].map((r) => <ellipse key={r} cy="-22" rx="8" ry="2.800" transform={`rotate(${r} 0 -22)`} />)}</g><circle cy="-22" r="3.800" fill={out("#6d3a1a")} />
    </>
  ),
  crane: <g className="clouds" fill="none" stroke="var(--bird)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M40 0l8 5 8-4M22 8l8 5 8-4M24-10l8 5 8-4M4 16l8 5 8-4M8-20l8 5 8-4" /></g>,
  blossom: <Tree a="#ffc6d9" b="#ff9fbf" />, blossomPale: <Tree a="#ffe0ea" b="#ffb6cd" />, leafy: <Tree a="#4f9d4a" b="#3d8a41" />,
  gold: <Tree a="#f4a63a" b="#e0702a" />, goldPale: <Tree a="#f7c04a" b="#e98a2e" />, rust: <Tree a="#e0702a" b="#f4a63a" />,
  budRose: <Bud c="#ffd1e0" />, budLemon: <Bud c="#fff3b0" />, budWhite: <Bud c="#ffffff" />,
  leafGold: <Leaf c="#f7c04a" />, leafAmber: <Leaf c="#e98a2e" />, leafRust: <Leaf c="#c8502a" />,
  snow0: <circle r="1.100" fill="#fff" />, snow1: <circle r="1.450" fill="#fff" />, snow2: <circle r="1.800" fill="#fff" />, snow3: <circle r="2.150" fill="#fff" />,
  petal0: <ellipse rx="2.600" ry="1.500" fill="#ff9fbf" />, petal1: <ellipse rx="2.600" ry="1.500" fill="#ffc6d9" />,
  airGold: <ellipse rx="3.200" ry="1.700" fill="#f7c04a" />, airAmber: <ellipse rx="3.200" ry="1.700" fill="#e98a2e" />, airRust: <ellipse rx="3.200" ry="1.700" fill="#c8502a" />,
  firefly: <circle r="1.700" fill="#ffe66b" />,
};

const Put = ({ p, x, y }: { p: Place; x: number; y: number }) => <g transform={`translate(${Math.round(x)} ${y}) scale(${p.s})`}>{p.r ? <g transform={`rotate(${p.r})`}>{ART[p.art]}</g> : ART[p.art]}</g>;

/** What grows and stands: drawn between the nearer hill and the ground. */
export function Plants({ season, t, w, h, lights, bare }: { season: Season; t: Trail; w: number; h: number; lights?: boolean; bare?: boolean }) {
  return <g className="plants">{onHill(season, h < LOW, lights, bare).map((p, i) => <Put key={i} p={p} x={p.x * w} y={Math.min(t.hillY(p.x * w), t.groundY(p.x * w)) + p.y} />)}</g>;
}

/** In front of the path, where the ground is wide: only on the tall picture. */
export function Front({ season, t, w, h }: { season: Season; t: Trail; w: number; h: number }) {
  if (h < LOW) return null;
  return <g className="plants">{inFront(season).map((p, i) => <Put key={i} p={p} x={p.x * w} y={t.groundY(p.x * w) + p.y} />)}</g>;
}

/** Snow, petals and leaves in the air, cranes on their way. */
export const Air = memo(function Air({ season, w, h, night, bare }: { season: Season; w: number; h: number; night: boolean; bare?: boolean }) {
  return (
    <g>
      {inAir(season, h < LOW, night, bare).map((p, i) => {
        const at = `translate(${Math.round(p.x * w)} ${Math.round(p.y * h)}) scale(${p.s})`;
        if (p.art === "crane") return <g key={i} className="cranes" transform={at}>{ART.crane}</g>;
        return <g key={i} transform={at}><g className={p.art === "firefly" ? "star" : "flake"} style={{ animationDelay: `${p.delay}s` }}>{p.r ? <g transform={`rotate(${p.r})`}>{ART[p.art]}</g> : ART[p.art]}</g></g>;
      })}
    </g>
  );
});
