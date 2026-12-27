import { useId } from "react";

/** The app's ground and mark colours; public/icon.svg and the launcher icons use the same. */
export const BRAND = { from: "#a9dcff", to: "#5fb2f7", mark: "#0b2f47", ring: "#ffffff" };
/** How full the ring is where it isn't tied to a goal. */
const RING = 0.74;

/**
 * The app mark: the letter Ф as a person with a raised head inside a goal ring, on a sky tile.
 * With `progress` (0–1) the ring shows how much of the goal is done.
 */
export function Logo({ size = 40, progress = RING }: { size?: number; progress?: number }) {
  const id = useId();
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id + "g"} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={BRAND.from} /><stop offset="1" stopColor={BRAND.to} /></linearGradient>
        <mask id={id + "m"} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="#fff" /><line x1="50" y1="24" x2="50" y2="87" stroke="#000" strokeWidth="18" strokeLinecap="round" />
        </mask>
      </defs>
      <rect width="100" height="100" rx="26" fill={`url(#${id}g)`} />
      <g fill="none" strokeWidth="10.5" mask={`url(#${id}m)`}>
        <circle cx="50" cy="54" r="23" stroke={BRAND.mark} opacity="0.32" />
        {progress > 0 && <circle className="logo-ring" pathLength="100" cx="50" cy="54" r="23" stroke={BRAND.ring} strokeDasharray={`${Math.min(1, progress) * 100} 100`} transform="rotate(-90 50 54)" />}
      </g>
      <line x1="50" y1="34" x2="50" y2="86" stroke={BRAND.mark} strokeWidth="10" strokeLinecap="round" />
      <circle cx="50" cy="17" r="8" fill={BRAND.mark} />
    </svg>
  );
}

export type DayPhase = "morning" | "day" | "evening" | "night";
export function dayPhase(d = new Date()): DayPhase {
  const h = d.getHours();
  return h >= 5 && h < 11 ? "morning" : h >= 11 && h < 17 ? "day" : h >= 17 && h < 22 ? "evening" : "night";
}

/** Colours of each kind of data, as in Samsung Health: one hue per thing, the same everywhere. */
export const HUES: Record<string, [string, string]> = {
  weight: ["#a78bfa", "#7c3aed"],
  steps: ["#4ade80", "#16a34a"],
  move: ["#38bdf8", "#0284c7"],
  activeMin: ["#38bdf8", "#0284c7"],
  activeKcal: ["#fb923c", "#ea580c"],
  distanceKm: ["#2dd4bf", "#0d9488"],
  sleepH: ["#a5b4fc", "#4f46e5"],
};
