import type { Lang } from "./types";

const locale = (lang: Lang) => (lang === "uk" ? "uk-UA" : "en-GB");

export function fmt(n: number | null | undefined, lang: Lang, dec = 1): string {
  if (n == null || Number.isNaN(n)) return "—";
  const s = Number(n).toFixed(dec);
  return lang === "uk" ? s.replace(".", ",") : s;
}
export function fmtInt(n: number | null | undefined, lang: Lang): string {
  if (n == null || Number.isNaN(n)) return "—";
  return Math.round(n).toLocaleString(locale(lang));
}
/** Parses user input, accepting both "136,2" and "136.2". */
export function num(v: string | number | null | undefined): number | null {
  if (v === "" || v == null) return null;
  const n = Number(String(v).trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
/** Minutes as hours and minutes: 340 → "5:40". */
export function hmin(min: number): string {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}
export function monthName(isoDate: string, lang: Lang): string {
  const [y, m] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(locale(lang), { month: "long", year: "numeric" });
}

/** Weight as the scale shows it: one decimal, or two when the scale measured hundredths (135,45). */
export function fmtKg(kg: number | null | undefined, lang: Lang, min = 1): string {
  if (kg == null || Number.isNaN(kg)) return "—";
  const hundredths = Math.round(kg * 100) % 10 !== 0;
  return fmt(kg, lang, hundredths ? 2 : min);
}

/** Minutes from a midnight as a clock shows them: 1500 is 01:00 of the next day. */
export const clock = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
