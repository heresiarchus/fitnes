import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import { useAwake, useDayPhase } from "../clock";
import { whenSeen } from "../launch";
import type { DayPhase } from "../lib/date";
import { lastSeen, setSeen } from "../lib/seen";
import { trail } from "../lib/trail";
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

/** Only to the right of the words that lie over the sky. */
const STARS = [[0.72, 0.05], [0.78, 0.14], [0.95, 0.27], [0.9, 0.06], [0.67, 0.27], [0.74, 0.42], [0.93, 0.44], [0.97, 0.13]];
/** Height of the sun or the moon in the sky: low in the morning and in the evening. */
const SUN: Record<DayPhase, number> = { morning: 0.44, day: 0.32, evening: 0.46, night: 0.32 };

/**
 * A landscape that means something: the person has walked as much of the path to the flag as
 * the share of the goal that is done. At the goal they stand by the flag with raised arms, the
 * flag flies, and for a moment they jump.
 */
export const Landscape = memo(function Landscape({ id, progress, height, flag = true, from = 0, figure = 1, day }: {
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
}) {
  const [box, w] = useWidth<HTMLDivElement>();
  const phase = useDayPhase();
  const awake = useAwake();
  const goal = progress != null && flag;
  const { p, walking } = useWalk(id, progress ?? 0, from, day);
  const met = goal && p >= 1;
  let art: ReactNode = null;
  if (w > 0) {
    const h = height, t = trail(w, h), low = h < 150;
    // On a low strip the sun keeps away from the flag and the person beside it.
    const sun = { x: w * (low ? 0.62 : 0.8), y: h * SUN[phase], r: low ? 11 : 24 };
    const at = t.at(p);
    // By the flag, not inside its pole.
    const x = met ? t.flag.x - 15 * figure : at.x, y = met ? t.at(1 - (15 * figure) / (w * 0.79)).y : at.y;
    art = (
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
        {phase === "night" && STARS.map(([a, b], i) => <circle key={i} className="star" cx={a * w} cy={b * h} r="1.4" style={{ animationDelay: `${i * 0.6}s` }} />)}
        <circle cx={sun.x} cy={sun.y} r={sun.r * 1.9} fill="var(--sun)" opacity="0.22" />
        {phase === "night"
          ? <path fill="var(--sun)" transform={`translate(${sun.x} ${sun.y}) scale(${sun.r / 10})`} d="M3-9.500A10 10 0 1 0 9.500 4 8.200 8.200 0 0 1 3-9.500Z" />
          : <circle cx={sun.x} cy={sun.y} r={sun.r} fill="var(--sun)" />}
        {phase !== "night" && (
          <g className="clouds" fill="var(--cl)">
            <path transform={`translate(${sun.x - w * 0.08} ${sun.y + sun.r * 1.1}) scale(${h / 330})`} d="M0 0h58a11 11 0 0 0-9-17 17 17 0 0 0-32-3A11 11 0 0 0 0 0Z" />
            {/* On a low strip this one would sit on the person's head. */}
            {!low && <path transform={`translate(${w * 0.4} ${h * 0.655}) scale(${h / 420})`} d="M0 0h58a11 11 0 0 0-9-17 17 17 0 0 0-32-3A11 11 0 0 0 0 0Z" />}
          </g>
        )}
        <path d={t.hills[0]} fill="var(--h1)" /><path d={t.hills[1]} fill="var(--h2)" /><path d={t.ground} fill="var(--h3)" />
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
        <g transform={`translate(${x} ${y}) scale(${figure})`}>
          <g key={met ? "met" : "way"} className={"walker" + (met ? " met" : walking ? " walking" : "")} stroke="var(--tr)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <circle cy="-23" r="5.500" fill="var(--tr)" stroke="none" />
            <path d="M0-15V-7" />
            <path className="leg a" d="M0-7-5 0" /><path className="leg b" d="M0-7 5 0" />
            <path d={met ? "M-8-21 0-14 8-21" : "M-6-11 0-14 6-10"} />
          </g>
        </g>
      </svg>
    );
  }
  return <div ref={box} className={"land sky-" + phase + (awake ? " awake" : "")} style={{ height }} aria-hidden="true">{art}</div>;
});
