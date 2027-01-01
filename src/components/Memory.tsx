import { useState } from "react";
import { Link } from "react-router-dom";
import { saveItem, useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { useToday } from "../clock";
import { ago, hardDay, memoryFor } from "../lib/memory";
import type { DaysMap } from "../lib/types";
import { longDay } from "./Yesterday";

const HIDDEN = "fitnes.memoryHidden";
const hiddenOn = () => { try { return localStorage.getItem(HIDDEN); } catch { return null; } };

/** On a hard day, one good thing from the diary of some time ago; nothing on the other days. */
export function Memory({ days }: { days: DaysMap }) {
  const { t, lang } = useI18n(), today = useToday();
  const diary = useItems("diary");
  const [hidden, setHidden] = useState(hiddenOn);
  const e = diary && hidden !== today && hardDay(days, today) ? memoryFor(diary, days, today) : null;
  if (!e) return null;
  const { unit, n } = ago(e.date, today);
  const close = () => { try { localStorage.setItem(HIDDEN, today); } catch { /* private mode: hidden until the page is opened again */ } setHidden(today); };
  return (
    <section className="block memory" aria-label={t("mem.title")}>
      <div className="memory-head">
        <span><b>{t("mem.title")}</b><small>{t(`mem.${unit}` as MessageKey, { n })}, {longDay(e.date, lang)}{unit === "years" && ` ${e.date.slice(0, 4)}`}</small></span>
        <button type="button" className="yd-x" aria-label={t("mem.hide")} onClick={close}>✕</button>
      </div>
      <blockquote>{e.event}</blockquote>
      <div className="memory-do">
        <Link className="link" to={`/?date=${e.date}`}>{t("mem.open")}</Link>
        <button type="button" className="link" onClick={() => void saveItem({ ...e, quiet: true })}>{t("mem.never")}</button>
      </div>
    </section>
  );
}
