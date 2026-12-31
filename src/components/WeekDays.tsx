import { useI18n } from "../i18n";
import { parseIso } from "../lib/date";
import type { Lang } from "../lib/types";

/** Monday first; the dates are any week that starts on a Sunday. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const weekday = (wd: number, lang: Lang) => parseIso(`2026-11-0${wd + 1}`).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short" });

/** Seven buttons, any of them on. */
export function WeekDays({ on, onToggle }: { on: number[] | undefined; onToggle: (wd: number) => void }) {
  const { lang } = useI18n();
  return <div className="lay-days">{WEEK.map((d) => <button key={d} type="button" className={"chip" + (on?.includes(d) ? " on" : "")} aria-pressed={!!on?.includes(d)} onClick={() => onToggle(d)}>{weekday(d, lang)}</button>)}</div>;
}
