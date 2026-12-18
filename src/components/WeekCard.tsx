import { useState } from "react";
import { useI18n } from "../i18n";
import { ddmm, weekDates } from "../lib/date";
import type { DaysMap, Settings } from "../lib/types";
import { PeriodNav } from "./PeriodNav";
import { StatGrid } from "./StatGrid";

/** The week's numbers against the targets, with arrows to older weeks. */
export function WeekCard({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const [offset, setOffset] = useState(0);
  const dates = weekDates(offset);
  const prev = weekDates(offset - 1);
  return (
    <section className="block" data-c="table" aria-label={t("week.title")}>
      <PeriodNav
        label={`${t("week.title")} ${ddmm(dates[0])}–${ddmm(dates[6])}`}
        offset={offset} onChange={setOffset}
        prevLabel={t("week.prev")} nextLabel={t("week.next")} nowLabel={t("week.now")}
      />
      <StatGrid days={days} dates={dates} prevDates={prev} settings={settings} weekly />
    </section>
  );
}
