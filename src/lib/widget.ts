import type { MessageKey, TFn } from "../i18n";
import { addDays, iso, parseIso } from "./date";
import { GOAL_DEFS, goalValue } from "./goals";
import type { DaysMap, GoalMetric, Lang, Settings } from "./types";
import { mainGoal } from "./week";

interface WidgetGoal { m: GoalMetric; label: string; unit: string; v: number | null; target: number; dec: number; floor?: number }
/** What the phone's widget draws from (read by WidgetState.java). Texts go along, so it speaks the app's language. */
export interface WidgetData {
  v: 1; date: string; at: number; lang: Lang; theme: Settings["theme"];
  none: string; action: string; unit: string; left: string; over: string; met: string; metShort: string; of: string; asOf: string; busy: string; weekTitle: string;
  /** The steps come from the watch, so the phone may bring newer ones by itself. */
  auto: boolean;
  goal: boolean; main: WidgetGoal; others: WidgetGoal[];
  /** The main measure over seven days ending on `date`; day names start from Sunday. */
  week: (number | null)[]; days: string[];
}

/**
 * Today's numbers for the home-screen widget: the path stands for the same goal as on the home screen.
 * `at` is when they were taken (ms), 0 when nothing has been read today.
 */
export function widgetData(days: DaysMap, s: Settings, t: TFn, lang: Lang, now: Date, at = now.getTime()): WidgetData {
  const date = iso(now), day = days[date];
  const main = mainGoal(s), metric = main?.metric ?? "steps";
  const goal = (m: GoalMetric, target: number): WidgetGoal => {
    const def = GOAL_DEFS.find((d) => d.metric === m)!;
    return {
      m, label: t(`wdg.g.${m}` as MessageKey), unit: def.unit ? t(def.unit) : "", v: goalValue(m, day), target, dec: def.step < 1 ? 1 : 0,
      ...(m === "activeMin" ? { floor: (day?.walkMin ?? 0) + (day?.cardioMin ?? 0) } : {}),
    };
  };
  return {
    v: 1, date, at, lang, theme: s.theme,
    none: "—", action: t("widget.action"), unit: t(`hero.u.${metric}` as MessageKey),
    left: t("hero.left"), over: t("hero.over"), met: t("hero.met"), metShort: t("wdg.met"), of: t("wdg.of"), weekTitle: t("wdg.week", { g: t(`wdg.g.${metric}` as MessageKey) }), asOf: t("wdg.asOf"), busy: t("wdg.busy"),
    auto: s.healthLinked && s.sources.steps,
    goal: !!main, main: goal(metric, main?.target ?? 0),
    others: s.goals.filter((g) => g.on && g.target > 0 && g.metric !== metric).map((g) => goal(g.metric, g.target)),
    week: Array.from({ length: 7 }, (_, i) => goalValue(metric, days[iso(addDays(now, i - 6))])),
    days: Array.from({ length: 7 }, (_, i) => parseIso(`2026-11-0${i + 1}`).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short" })),
  };
}
