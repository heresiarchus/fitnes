import type { DayType } from "./types";

/**
 * What the landscape shows of the day besides the goal: the season by the phone's date, and what
 * the little man is doing. Everything comes from answers that are already there; nothing is asked.
 */
export type Season = "winter" | "spring" | "summer" | "autumn";
const MONTHS: Season[] = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];
export const seasonOf = (date: string): Season => MONTHS[Number(date.slice(5, 7)) - 1] ?? "summer";

/** The fir has lights around the New Year. */
export const LIGHTS_FROM = "12-19", LIGHTS_TILL = "01-14";
export const holidays = (date: string) => { const d = date.slice(5); return d >= LIGHTS_FROM || d <= LIGHTS_TILL; };

/** `walk` is also the one who stands by the flag with raised arms when the goal is reached. */
export type Pose = "walk" | "look" | "wave" | "sit" | "stretch" | "coffee" | "strong" | "ill" | "duty" | "fire" | "sleep";

export interface DayFacts {
  date: string;
  hour: number;
  ill?: boolean;
  type?: DayType;
  /** Yesterday was a duty: the morning after it is for sleeping, chosen as the kind of day or not yet. */
  afterDuty?: boolean;
  /** Every required answer is there. */
  closed?: boolean;
  /** 0–1 of the day's goal. */
  share?: number;
  strength?: boolean;
  sleepMin?: number;
}

/** Less than this share of the goal is no walk yet. */
export const BEGUN = 0.05;
const SHORT_NIGHT = 6 * 60, IDLE: Pose[] = ["walk", "look", "wave", "sit"];

/** Always the same for the same part of the same day, so the picture doesn't change on every look. */
function idle(date: string, hour: number): Pose {
  let h = hour < 11 ? 1 : hour < 17 ? 2 : 3;
  for (const c of date) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return IDLE[((h ^ (h >>> 7)) >>> 0) % IDLE.length];
}

/** What the person does on the home screen and in the widgets. The first line that fits wins. */
export function poseOf({ date, hour, ill, type, afterDuty, closed, share = 0, strength, sleepMin }: DayFacts): Pose {
  if (ill) return "ill";
  if (type === "duty") return "duty";
  if (hour >= 23 || hour < 5) return "sleep";
  if (closed && hour >= 17) return "fire";
  if ((type === "postduty" || (!type && afterDuty)) && hour < 14) return "sleep";
  if (share >= 1) return "walk";
  if (strength) return "strong";
  if (type === "off") return "sit";
  if (hour < 11 && sleepMin != null && sleepMin < SHORT_NIGHT) return "coffee";
  if (hour < 11 && share < BEGUN) return "stretch";
  return idle(date, hour);
}
