import type { BpEpisode, DayEntry, TempReading } from "./types";

/** Orders readings by their HH:MM time; readings without a time go last. */
export function byTime<T extends { time: string }>(a: T, b: T): number {
  const x = a.time || "99:99", y = b.time || "99:99";
  return x < y ? -1 : x > y ? 1 : 0;
}

/** The day's temperature readings, including the single reading kept by older entries. */
export function tempReadings(d: DayEntry | undefined): TempReading[] {
  if (d?.temps) return d.temps;
  return d?.temp != null ? [{ time: d.tempTime ?? "", value: d.temp }] : [];
}

/** The day's pressure readings taken while ill, including the single reading of older entries. */
export function sickBpReadings(d: DayEntry | undefined): BpEpisode[] {
  if (d?.sickBps) return d.sickBps;
  return d?.sickBp ? [d.sickBp] : [];
}

/** "135/88 p92" */
export const bpText = (v: BpEpisode) => (v.sys ?? "") + "/" + (v.dia ?? "") + (v.pulse != null ? " p" + v.pulse : "");

/** "08:10 37.2; 19:40 37.8" */
export const tempsText = (list: TempReading[]) => list.map((r) => (r.time ? r.time + " " : "") + r.value).join("; ");

/** "08:10 135/88 p92; 19:45 128/80" */
export const sickBpsText = (list: BpEpisode[]) => list.map((r) => (r.time ? r.time + " " : "") + bpText(r)).join("; ");
