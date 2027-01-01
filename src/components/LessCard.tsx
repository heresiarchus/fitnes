import { useMemo, useState } from "react";
import { useToday } from "../clock";
import { updateSettings } from "../db";
import { useI18n } from "../i18n";
import { type Less, lessOffer, withLess, withoutLess } from "../lib/less";
import type { DaysMap, FieldRule, Settings } from "../lib/types";
import { fieldTitle } from "./fieldText";

/** A question that tells nothing new, offered to be asked less often; null when every question earns its place. */
export function useLessCard(days: DaysMap, settings: Settings) {
  const { t } = useI18n(), today = useToday();
  const offer = useMemo(() => lessOffer(days, settings, today), [days, settings, today]);
  // What was just agreed stays in sight, with the way back.
  const [done, setDone] = useState<{ o: Less; was: FieldRule | undefined } | null>(null);
  const o = done?.o ?? offer;
  if (!o) return null;
  const title = fieldTitle(settings, o.id, t);
  const answer = (yes: boolean) => {
    if (yes) setDone({ o, was: settings.layout?.[o.id] });
    void updateSettings((s) => withLess(s, o, yes, today));
  };
  const back = () => { const was = done!.was; setDone(null); void updateSettings((s) => withoutLess(s, o.id, was)); };
  return (
    <section className="block" aria-label={t("less.title")}>
      <div className="head-row"><h2>{t("less.title")}</h2></div>
      {done ? (
        <>
          <p className="status ok" role="status" style={{ margin: 0 }}>{t(o.to === "week" ? "less.doneWeek" : "less.doneOpt", { title })}</p>
          <button type="button" onClick={back}>{t("less.back")}</button>
        </>
      ) : (
        <>
          <p className="status" style={{ margin: 0 }}>{t(o.why === "same" ? "less.same" : "less.alone", { title, n: o.n })} {t("less.stays")}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => answer(true)}>{t(o.to === "week" ? "less.week" : "less.opt")}</button>
            <button type="button" onClick={() => answer(false)}>{t("less.keep")}</button>
          </div>
        </>
      )}
    </section>
  );
}
