import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAwake, useToday } from "../clock";
import { useScene } from "../look";
import { whenSeen } from "../launch";
import type { DayPhase } from "../lib/date";
import { holidays, type Pose, type Season, seasonOf } from "../lib/scene";
import { LOW } from "../lib/seasons";
import { lastSeen, setSeen } from "../lib/seen";
import { trail } from "../lib/trail";
import { Figure, REACH, TURNS } from "./Figure";
import { Air, Front, Plants } from "./Seasons";
import { useWidth } from "./useWidth";

const WALK_MS = 1200;

/** Moves from the share shown last to the new one. The first time it starts at `from`. */
function useWalk(key: string, target: number, from: number, day?: string): { p: number; walking: boolean } {
  const [p, setP] = useState(() => lastSeen(key) ?? from);
  const now = useRef(p);
  useEffect(() => {
    const start = now.current;
    setSeen(key, target, day);
    if (start === target) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { now.current = target; setP(target); return; }
    let t0 = 0, id = 0;
    const off = whenSeen(() => { id = requestAnimationFrame(function step(t) {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / WALK_MS), e = 1 - (1 - k) ** 3;
      now.current = k === 1 ? target : start + (target - start) * e;
      setP(now.current);
      if (k < 1) id = requestAnimationFrame(step);
    }); });
    return () => { off(); cancelAnimationFrame(id); };
  }, [key, target, day]);
  return { p, walking: p !== target };
}

const GLAD_MS = 3400;
/** Just walked up to the flag: joy first, whatever the day is like otherwise. */
function useArrival(walking: boolean, there: boolean): boolean {
  const [glad, setGlad] = useState(false);
  const was = useRef(false);
  // Before the next picture, or the other pose would flash in between.
  useLayoutEffect(() => {
    const arrived = was.current && !walking && there;
    was.current = walking;
    setGlad(arrived);
    if (!arrived) return;
    const id = setTimeout(() => setGlad(false), GLAD_MS);
    return () => clearTimeout(id);
  }, [walking, there]);
  return glad;
}
/** Not the time for jumping. */
const CALM = new Set<Pose | undefined>(["ill", "duty", "sleep"]);

/** Only to the right of the words that lie over the sky. */
const STARS = [[0.72, 0.05], [0.78, 0.14], [0.95, 0.27], [0.9, 0.06], [0.67, 0.27], [0.74, 0.42], [0.93, 0.44], [0.97, 0.13]];
/** Height of the sun or the moon in the sky: low in the morning and in the evening. */
const SUN: Record<DayPhase, number> = { morning: 0.44, day: 0.32, evening: 0.46, night: 0.32 };

/** The classes that give a sky its colours: the time of day and, over it, the season. */
export const skyClass = (phase: DayPhase, season: Season) => `sky sky-${phase} in-${season}`;
/** The colours the app is in, and the season of today or of another date. */
export function useSky(date?: string): { phase: DayPhase; sky: string } {
  const phase = useScene(), today = useToday(), season = seasonOf(date ?? today);
  return { phase, sky: skyClass(phase, season) };
}

export interface PictureProps {
  w: number; h: number; phase: DayPhase; season: Season;
  /** Share of the path walked. */
  p: number;
  /** There is a path and a flag to reach. */
  goal: boolean;
  walking?: boolean; figure?: number; pose?: Pose; pair?: boolean; lights?: boolean;
  /** Nothing grows on the left: something is put over it. */
  bare?: boolean;
}

/** Everything that stays where it is while the person walks. */
const Backdrop = memo(function Backdrop({ w, h, phase, season, lights, bare }: Pick<PictureProps, "w" | "h" | "phase" | "season" | "lights" | "bare">) {
  const t = trail(w, h), low = h < LOW, night = phase === "night";
  // On a low strip the sun keeps away from the flag and the person beside it.
  const sun = { x: w * (low ? 0.66 : 0.8), y: h * SUN[phase], r: low ? 11 : 24 };
  return (
    <>
      {night && STARS.map(([a, b], i) => <circle key={i} className="star" cx={a * w} cy={b * h} r="1.4" style={{ animationDelay: `${i * 0.6}s` }} />)}
      <circle cx={sun.x} cy={sun.y} r={sun.r * 1.9} fill="var(--sun)" opacity="0.22" />
      {night
        ? <path fill="var(--sun)" transform={`translate(${sun.x} ${sun.y}) scale(${sun.r / 10})`} d="M3-9.500A10 10 0 1 0 9.500 4 8.200 8.200 0 0 1 3-9.500Z" />
        : <circle cx={sun.x} cy={sun.y} r={sun.r} fill="var(--sun)" />}
      {!night && (
        <g className="clouds" fill="var(--cl)">
          <path transform={`translate(${sun.x - w * 0.08} ${sun.y + sun.r * 1.1}) scale(${h / 330})`} d="M0 0h58a11 11 0 0 0-9-17 17 17 0 0 0-32-3A11 11 0 0 0 0 0Z" />
          {/* On a low strip this one would sit on the person's head; in autumn the cranes fly there. */}
          {!low && season !== "autumn" && <path transform={`translate(${w * 0.4} ${h * 0.655}) scale(${h / 420})`} d="M0 0h58a11 11 0 0 0-9-17 17 17 0 0 0-32-3A11 11 0 0 0 0 0Z" />}
        </g>
      )}
      <path d={t.hills[0]} fill="var(--g1)" /><path d={t.hills[1]} fill="var(--g2)" />
      <Plants season={season} t={t} w={w} h={h} lights={lights} bare={bare} />
      <path d={t.ground} fill="var(--g3)" />
      <Front season={season} t={t} w={w} h={h} />
    </>
  );
});

/** The drawing itself, in real pixels. */
export function Picture({ w, h, phase, season, p, goal, walking = false, figure = 1, pose = "walk", pair, lights, bare }: PictureProps) {
  const t = trail(w, h), met = goal && p >= 1, night = phase === "night";
  const turned = p > 0.5 && TURNS.has(pose);
  // By the flag, not inside its pole; a companion or a tent at the very start is still in the picture.
  const reach = (turned && pair ? 32 : walking ? REACH.walk : REACH[pose]) * figure;
  const x = Math.max((pair && !turned ? 30 : pose === "sleep" && !walking ? 24 : 0) * figure, goal ? Math.min(t.at(p).x, t.flag.x - reach) : t.at(p).x);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
      <Backdrop w={w} h={h} phase={phase} season={season} lights={lights} bare={bare} />
      {goal && (
        <>
          <path d={t.walked(1)} fill="none" stroke="var(--tr)" strokeWidth="3" strokeDasharray="1 8" strokeLinecap="round" opacity="0.7" />
          {p > 0 && <path d={t.walked(p)} fill="none" stroke="var(--tr)" strokeWidth="4" strokeLinecap="round" />}
          <g transform={`translate(${t.flag.x} ${t.flag.y}) scale(${figure})`}>
            <line y2="-36" stroke="var(--tr)" strokeWidth="3" strokeLinecap="round" />
            {/* Hanging until the goal is reached, then flying. */}
            {met
              ? <g className="flag"><path d="M1.500-37C9-41 15-33 25-37V-23C15-19 9-27 1.500-23Z" fill="var(--flag)" /></g>
              : <path d="M1.500-36C7-35 9-31 8.500-25 8-20 10-18 8-15 5-17 3-19 1.500-20Z" fill="var(--flag)" />}
          </g>
        </>
      )}
      <g transform={`translate(${x} ${t.groundY(x)}) scale(${figure})`}>
        <Figure pose={pose} season={season} met={met} walking={walking} lit={night || phase === "evening"} turned={turned} pair={pair} />
      </g>
      <Air season={season} w={w} h={h} night={night} bare={bare} />
    </svg>
  );
}

/**
 * A landscape that means something: the person has walked as much of the path to the flag as
 * the share of the goal that is done. At the goal they stand by the flag with raised arms, the
 * flag flies, and for a moment they jump. `pose` is what else is known about the day.
 */
export const Landscape = memo(function Landscape({ id, progress, height, flag = true, from = 0, figure = 1, day, date, pose, pair, bare }: {
  /** What the progress belongs to (page and date), to continue from the last shown place. */
  id: string;
  /** 0–1, or null when there is no goal: then there is no path, only the view. */
  progress: number | null;
  height: number;
  flag?: boolean;
  from?: number;
  /** Size of the person and the flag. */
  figure?: number;
  /** Remember the place after the app is closed too, for this day. */
  day?: string;
  /** The date whose season it is; today by default. */
  date?: string;
  pose?: Pose;
  /** Someone is beside them. */
  pair?: boolean;
  bare?: boolean;
}) {
  const [box, w] = useWidth<HTMLDivElement>();
  const phase = useScene(), today = useToday(), on = date ?? today;
  const awake = useAwake();
  const { p, walking } = useWalk(id, progress ?? 0, from, day);
  const goal = progress != null && flag, glad = useArrival(walking, goal && p >= 1) && !CALM.has(pose);
  return (
    <div ref={box} className={"land" + (awake ? " awake" : "")} style={{ height }} aria-hidden="true">
      {w > 0 && <Picture w={w} h={height} phase={phase} season={seasonOf(on)} p={p} goal={goal} walking={walking} figure={figure} pose={glad ? "walk" : pose} pair={pair} lights={holidays(on)} bare={bare} />}
    </div>
  );
});
