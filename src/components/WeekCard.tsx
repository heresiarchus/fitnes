import { useState } from "react";
import { useI18n } from "../i18n";
import { ddmm, weekDates } from "../lib/date";
import type { DaysMap, Settings } from "../lib/types";
import { PeriodNav } from "./PeriodNav";
import { SparkRows } from "./SparkRows";

/** The week's numbers against the targets, with arrows to older weeks. */
export function WeekCard({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const [offset, setOffset] = useState(0);
  const dates = weekDates(offset);
  return (
    <section className="block" data-c="table" aria-label={t("week.title")}>
      <PeriodNav
        label={`${t("week.title")} ${ddmm(dates[0])}–${ddmm(dates[6])}`}
        offset={offset} onChange={setOffset}
        prevLabel={t("week.prev")} nextLabel={t("week.next")} nowLabel={t("week.now")}
      />
      <SparkRows days={days} settings={settings} kind="week" offset={offset} />
    </section>
  );
}
