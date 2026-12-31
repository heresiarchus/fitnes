import type { ReactNode } from "react";
import { useI18n } from "../i18n";

/** A readable date with the invisible date field over it: a tap opens the phone's calendar. */
export function DatePick({ date, max, onDate, className = "date-pick", children }: { date: string; max?: string; onDate: (d: string) => void; className?: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <label className={className}>
      {children}
      <input type="date" aria-label={t("form.date")} value={date} max={max} onChange={(e) => e.target.value && onDate(e.target.value)}
        onClick={(e) => { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.(); } catch { /* not allowed here */ } }} />
    </label>
  );
}
