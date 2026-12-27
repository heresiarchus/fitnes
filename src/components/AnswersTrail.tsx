import type { ReactNode } from "react";
import { useDayPhase } from "../clock";
import { useI18n } from "../i18n";
import { Landscape } from "./Landscape";

/** The day's questions as a path: each answer is a step, the last one brings the person to the flag. */
export function AnswersTrail({ date, done, total, children }: { date: string; done: number; total: number; children?: ReactNode }) {
  const { t } = useI18n();
  const phase = useDayPhase();
  const p = total ? done / total : 1;
  return (
    <div className={"atrail sky-" + phase}>
      <Landscape id={"day:" + date} progress={p} from={p} height={104} figure={0.9} />
      <p>{children}<b>{done >= total ? t("day.allAnswered") : t("day.answered", { n: done, of: total })}</b></p>
    </div>
  );
}
