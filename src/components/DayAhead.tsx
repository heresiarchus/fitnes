import { useI18n } from "../i18n";
import { andList } from "../i18n/plural";
import { dueName, eveningOf } from "../lib/due";
import { clock } from "../lib/format";
import { dayAsks, habitField } from "../lib/layout";
import type { BuiltInField, DaysMap, Settings } from "../lib/types";
import { Head } from "./Head";
import { ModePicker } from "./ModePicker";

/** A day that hasn't come yet: what it will ask about and when it will remind, and the set for it can be chosen now. */
export function DayAhead({ days, settings, date }: { days: DaysMap; settings: Settings; date: string }) {
  const { t, lang } = useI18n();
  const list = dayAsks(settings, date, days[date], false).asked.map((id) => (id.startsWith("habit:") ? `«${settings.habits.find((h) => habitField(h) === id)?.title}»` : dueName({ kind: "field", id: id as BuiltInField }, t)));
  const evening = eveningOf(settings, date, days[date]);
  return (
    <section className="block day-ahead" data-c="goal">
      <Head icon="bell" title={t("day.ahead")} />
      <p>{list.length ? t("day.aheadAsk", { list: andList(list, lang) }) : t("day.aheadNone")}{evening && ` ${t("day.aheadAt", { t: clock(evening.from) })}`}</p>
      <ModePicker settings={settings} date={date} day={days[date]} />
    </section>
  );
}
