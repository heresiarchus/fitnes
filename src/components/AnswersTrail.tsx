import { type ReactNode, useState } from "react";
import { type TFn, useI18n } from "../i18n";
import { parseIso } from "../lib/date";
import type { DayType } from "../lib/types";
import { Landscape, useSky } from "./Landscape";

/** "3 із 9 відповідей"; the word follows the second number. */
export const answeredText = (t: TFn, done: number, total: number) =>
  done >= total ? t("day.allAnswered") : t("day.answered", { n: done, of: total });

/** A day closed before it was opened has its stamp from the start; one closed before the eyes gets it now. */
export function useFreshStamp(date: string, closed: boolean, known = true): boolean {
  const [opened, setOpened] = useState(known ? { date, closed } : null);
  if (known && opened?.date !== date) setOpened({ date, closed });
  return closed && opened?.date === date && !opened.closed;
}

/** A postmark with the date. The words beside it say the same, so it is only a picture. */
export function DayStamp({ date, fresh }: { date: string; fresh: boolean }) {
  const { t, lang } = useI18n();
  const d = parseIso(date).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { day: "numeric", month: "short" });
  return (
    <svg className={"stamp" + (fresh ? " fresh" : "")} viewBox="0 0 118 118" aria-hidden="true">
      {/* Rubber never prints evenly. */}
      <filter id="stamp-ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence baseFrequency="0.045" numOctaves="2" seed="4" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="3.4" /></filter>
      <g filter="url(#stamp-ink)">
        <g fill="none" stroke="currentColor" strokeWidth="3.4"><circle cx="59" cy="59" r="54" /><circle cx="59" cy="59" r="47" strokeWidth="1.8" /><path d="M14 43h90M14 75h90" strokeWidth="2" /></g>
        <g fill="currentColor" textAnchor="middle" fontWeight="800"><text x="59" y="67" fontSize="23">{d}</text><text x="59" y="35" fontSize="16">{t("stamp.day")}</text><text x="59" y="93" fontSize="16">{t("stamp.closed")}</text></g>
      </g>
    </svg>
  );
}

/**
 * The day's questions as a path: each answer is a step, the last one brings the person to the
 * flag and puts a stamp on the day. It goes away with an answer taken back.
 */
export function AnswersTrail({ date, done, total, ill, type, pair, children }: { date: string; done: number; total: number; ill?: boolean; type?: DayType; pair?: boolean; children?: ReactNode }) {
  const { t } = useI18n();
  const { sky } = useSky();
  const p = total ? done / total : 1, closed = total > 0 && done >= total;
  const fresh = useFreshStamp(date, closed);
  return (
    <div className={"atrail " + sky}>
      <Landscape id={"day:" + date} progress={p} from={p} height={104} figure={0.9} pose={ill ? "ill" : type === "duty" ? "duty" : "walk"} pair={pair} bare={closed} />
      <p>{children}<b>{answeredText(t, done, total)}</b></p>
      {closed && <DayStamp key={date} date={date} fresh={fresh} />}
    </div>
  );
}
