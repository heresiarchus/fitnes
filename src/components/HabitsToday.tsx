import { Link } from "react-router-dom";
import { useToday } from "../clock";
import { updateDay } from "../db";
import { useI18n } from "../i18n";
import { type HabitRow, markFromRow, rowFromMark, stampRow } from "../lib/dayForm";
import { activeHabits, isHabit, markOf, withMark } from "../lib/habits";
import { forDay } from "../lib/modes";
import type { DaysMap, Settings } from "../lib/types";
import { HabitMarker } from "./HabitMarker";
import { Head } from "./Head";

/** Today's habits on the home screen, one row of buttons each: a tap saves the mark straight away. */
export function HabitsToday({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const today = useToday();
  const habits = activeHabits(forDay(settings, today, days[today]).habits, today).filter(isHabit);
  if (!habits.length) return null;
  const day = days[today];

  function save(h: (typeof habits)[number], row: HabitRow) {
    void updateDay(today, (d) => withMark(d, h.id, markFromRow(h, stampRow(rowFromMark(markOf(d, h.id)), row, today))));
  }

  return (
    <section className="block habits-compact" data-c="habits">
      <Head icon="habits" title={t("habit.title")} />
      {habits.map((h) => {
        const row: HabitRow = rowFromMark(markOf(day, h.id));
        return <HabitMarker key={h.id} habit={h} row={row} onChange={(r) => save(h, r)} compact />;
      })}
      <Link className="link" to="/log">{t("habit.details")} →</Link>
    </section>
  );
}
