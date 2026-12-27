const pad = (n: number) => (n < 10 ? "0" : "") + n;

export function iso(d: Date): string {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}
export function parseIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}
export function mondayOf(d: Date): Date {
  return addDays(d, -((d.getDay() + 6) % 7));
}
export function ddmm(s: string): string {
  const p = s.split("-");
  return p[2] + "." + p[1];
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 864e5);
}
export function rangeDates(startIso: string, count: number): string[] {
  const start = parseIso(startIso);
  return Array.from({ length: count }, (_, i) => iso(addDays(start, i)));
}
/** Monday–Sunday of the week `offset` weeks from the week containing `today`. */
export function weekDates(offset: number, today = new Date()): string[] {
  return rangeDates(iso(addDays(mondayOf(today), offset * 7)), 7);
}
/** All days of the month `offset` months from the month containing `today`. */
export function monthDates(offset: number, today = new Date()): string[] {
  const first = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const len = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return rangeDates(iso(first), len);
}

/** "Sunday, 27 December". The weekday is asked for by itself: next to a date some Android web views write it in Ukrainian in the accusative («Неділю, 27 грудня»). */
export function dayTitle(d: string | Date, lang: string): string {
  const day = typeof d === "string" ? parseIso(d) : d, rest = { day: "numeric", month: "long" } as const;
  if (lang !== "uk") return day.toLocaleDateString("en-GB", { weekday: "long", ...rest });
  return `${day.toLocaleDateString("uk-UA", { weekday: "long" })}, ${day.toLocaleDateString("uk-UA", rest)}`;
}

export type DayPhase = "morning" | "day" | "evening" | "night";
export function dayPhase(d = new Date()): DayPhase {
  const h = d.getHours();
  return h >= 5 && h < 11 ? "morning" : h >= 11 && h < 17 ? "day" : h >= 17 && h < 22 ? "evening" : "night";
}
