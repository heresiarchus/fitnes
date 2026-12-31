import type { ReactNode } from "react";
import { useDayPhase } from "../clock";
import { type TFn, useI18n } from "../i18n";
import { Landscape } from "./Landscape";

/** "3 із 9 відповідей"; the word follows the second number. */
export const answeredText = (t: TFn, done: number, total: number) =>
  done >= total ? t("day.allAnswered") : t(total % 10 === 1 && total % 100 !== 11 ? "day.answeredOne" : "day.answered", { n: done, of: total });

/** The day's questions as a path: each answer is a step, the last one brings the person to the flag. */
export function AnswersTrail({ date, done, total, children }: { date: string; done: number; total: number; children?: ReactNode }) {
  const { t } = useI18n();
  const phase = useDayPhase();
  const p = total ? done / total : 1;
  return (
    <div className={"atrail sky-" + phase}>
      <Landscape id={"day:" + date} progress={p} from={p} height={104} figure={0.9} />
      <p>{children}<b>{answeredText(t, done, total)}</b></p>
    </div>
  );
}
