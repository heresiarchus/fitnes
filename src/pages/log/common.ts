import type { Dispatch, SetStateAction } from "react";
import type { MessageKey } from "../../i18n";
import type { DayFormState } from "../../lib/dayForm";

/** What every block of the form works with. */
export interface FormProps {
  f: DayFormState;
  setF: Dispatch<SetStateAction<DayFormState>>;
  /** One field changed. */
  set: <K extends keyof DayFormState>(k: K, v: DayFormState[K]) => void;
}

/** The mark in a card's corner: answered, or still to do. */
export interface Chip { text: string; tone: "ok" | "todo" }
export const okChip = (text: string): Chip => ({ text, tone: "ok" });
export const todoChip = (text: string): Chip => ({ text, tone: "todo" });

export const nowHm = () => new Date().toTimeString().slice(0, 5);

export const CARDIO = ["bike", "pool", "elliptical", "rower", "cycle", "run"] as const;
/** Which of the kinds in the list a stored activity is. */
export function cardioKindOf(what: string, t: (k: MessageKey) => string, hasMinutes: boolean): string {
  const w = what.trim().toLowerCase();
  for (const k of CARDIO) if (w === t(`cardio.${k}` as MessageKey).toLowerCase()) return k;
  return w || hasMinutes ? "other" : "";
}
