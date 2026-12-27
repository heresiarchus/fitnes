import { change, datesBetween, type MetricId, mean, present, series } from "./analytics";
import { addDays, iso, mondayOf } from "./date";
import type { DaysMap, WorkoutItem } from "./types";

/**
 * Averages for a week or 30 days and how they differ from the period before, in plain words:
 * the "Підсумки" tab of the sheet, so Claude reads ready numbers instead of adding up days.
 * Every number says how many days it rests on, and nothing is said about what isn't measured.
 */
export interface PeriodSummary { period: "тиждень" | "30 днів"; from: string; to: string; summary: string }

/** Weeks and 30-day periods written to the sheet, newest first. */
const WEEKS = 12, MONTHS = 6;

const n = (v: number, d = 1) => String(Math.round(v * 10 ** d) / 10 ** d);
const signed = (v: number, d = 1) => `${v > 0 ? "+" : ""}${n(v, d)}`;

interface Line { metric: MetricId; name: string; unit: string; digits: number; /** Difference in percent, or in the unit itself. */ diff: "pct" | "abs" }
const LINES: Line[] = [
  { metric: "steps", name: "кроки", unit: " за день", digits: 0, diff: "pct" },
  { metric: "active", name: "активний час", unit: " хв за день", digits: 0, diff: "pct" },
  { metric: "distance", name: "відстань", unit: " км за день", digits: 1, diff: "pct" },
  { metric: "weight", name: "вага зранку", unit: " кг", digits: 2, diff: "abs" },
  { metric: "sleep", name: "сон", unit: " год", digits: 1, diff: "abs" },
  { metric: "pulse", name: "пульс спокою", unit: "", digits: 0, diff: "abs" },
  { metric: "feel", name: "самопочуття", unit: " з 5", digits: 1, diff: "abs" },
];

function describe(days: DaysMap, workouts: WorkoutItem[], from: string, to: string, beforeFrom: string, beforeTo: string): string {
  const dates = datesBetween(from, to), before = datesBetween(beforeFrom, beforeTo);
  const parts: string[] = [];
  const count = (k: number) => `${k} дн. із ${dates.length}`;
  for (const l of LINES) {
    const xs = present(series(days, l.metric, dates)), prev = present(series(days, l.metric, before));
    const m = mean(xs), p = mean(prev);
    if (m == null) continue;
    const pct = change(m, p);
    const diff = p == null ? "" : l.diff === "pct" ? (pct == null ? "" : `, ${signed(pct, 0)}% до попереднього`) : `, ${signed(m - p, l.digits || 1)} до попереднього`;
    parts.push(`${l.name} ${n(m, l.digits)}${l.unit} (${count(xs.length)}${diff})`);
  }
  const sys = present(series(days, "bpSys", dates)), dia = present(series(days, "bpDia", dates));
  if (sys.length && dia.length) {
    const p = mean(present(series(days, "bpSys", before)));
    parts.push(`тиск ${n(mean(sys)!, 0)}/${n(mean(dia)!, 0)} (${count(sys.length)}${p == null ? "" : `, верхній ${signed(mean(sys)! - p, 0)} до попереднього`})`);
  }
  const strength = dates.filter((d) => days[d]?.strength?.length).length;
  if (strength) parts.push(`силових днів ${strength}`);
  const ws = workouts.filter((w) => !w.deleted && w.date >= from && w.date <= to);
  if (ws.length) parts.push(`тренувань із годинника ${ws.length}, разом ${ws.reduce((a, w) => a + w.durationMin, 0)} хв`);
  const ill = dates.filter((d) => days[d]?.ill).length;
  if (ill) parts.push(`днів хвороби ${ill}`);
  const flags = dates.filter((d) => days[d]?.flags?.length).length;
  if (flags) parts.push(`днів із тривожними ознаками ${flags}`);
  return parts.join("; ");
}

/** Finished weeks (Monday to Sunday) and 30-day stretches ending yesterday; empty ones are left out. */
export function periodSummaries(days: DaysMap, workouts: WorkoutItem[], now = new Date()): PeriodSummary[] {
  const out: PeriodSummary[] = [];
  const add = (period: PeriodSummary["period"], end: Date, len: number) => {
    const from = iso(addDays(end, -(len - 1))), to = iso(end);
    const summary = describe(days, workouts, from, to, iso(addDays(end, -(2 * len - 1))), iso(addDays(end, -len)));
    if (summary) out.push({ period, from, to, summary });
  };
  const sunday = addDays(mondayOf(now), -1);
  for (let i = 0; i < WEEKS; i++) add("тиждень", addDays(sunday, -7 * i), 7);
  for (let i = 0; i < MONTHS; i++) add("30 днів", addDays(now, -1 - 30 * i), 30);
  return out;
}
