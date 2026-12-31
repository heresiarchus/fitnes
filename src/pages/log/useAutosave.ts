import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import { deleteItem, saveItem, updateDay } from "../../db";
import { useI18n } from "../../i18n";
import { applyForm, type DayFormState, type FromOptions, storedForm, takeStored } from "../../lib/dayForm";
import { sameDay } from "../../lib/merge";
import type { DayEntry, DiaryItem, Habit } from "../../lib/types";

interface Props {
  date: string;
  /** The day as it is stored now. */
  entry: DayEntry | undefined;
  f: DayFormState;
  setF: Dispatch<SetStateAction<DayFormState>>;
  prevWeight: number | null;
  habits: Habit[];
  opt: Omit<FromOptions, "keep">;
  diary: DiaryItem[] | undefined;
  /** Answers from elsewhere came into the form: as it is now, and as it was drawn. */
  onTaken: (form: DayFormState, drawn: DayFormState) => void;
}

/**
 * Autosave: every change is written shortly after it is made; nothing waits for an evening "save".
 * Only what was changed here is written: `base` is the form as the stored day has it, so answers
 * given meanwhile on another device, or numbers from the watch, are never written over.
 */
export function useAutosave({ date, entry, f, setF, prevWeight, habits, opt, diary, onTaken }: Props): { savedAt: string | null; saveErr: string } {
  const { t } = useI18n();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState("");
  const fRef = useRef(f);
  const base = useRef<DayFormState>(null as unknown as DayFormState);
  base.current ??= storedForm(entry, prevWeight, habits);
  const start = useRef(f);
  const dirty = useRef(false);
  const firstRender = useRef(true);

  async function persist() {
    if (!dirty.current) return;
    dirty.current = false;
    const form = fRef.current, was = base.current;
    let wrote = false;
    try {
      const now = new Date();
      const day = await updateDay(date, (d) => { const next = applyForm(d, was, form, opt, now); wrote = next !== d; return next; });
      // Answers that came from another device during the write stay as they came.
      const came = base.current;
      base.current = came === was ? form : Object.fromEntries((Object.keys(form) as (keyof DayFormState)[]).map((k) => [k, came[k] === was[k] ? form[k] : came[k]])) as unknown as DayFormState;
      if (!wrote) return;
      // The day's good thing also lives in the diary, so it reaches the therapist export.
      if (form.positive.trim() !== was.positive.trim()) {
        const id = "dd-" + date;
        const existing = diary?.find((x) => x.id === id);
        if (day?.positive) await saveItem({ id, kind: "diary", date, event: day.positive, share: existing?.share ?? true, createdAt: existing?.createdAt ?? now.toISOString(), updatedAt: "" });
        else if (existing) await deleteItem(existing);
      }
      setSavedAt(now.toTimeString().slice(0, 5));
      setSaveErr("");
    } catch (err) {
      // Still unsaved: the next change, or leaving the page, tries again.
      dirty.current = true;
      setSaveErr(t("form.error", { e: (err as Error).message }));
    }
  }

  // The stored day changed under the open form (another device, the watch): its new answers appear here.
  const seen = useRef(entry);
  useEffect(() => {
    const was = seen.current;
    if (was === entry) return;
    seen.current = entry;
    if (sameDay(was, entry)) return;
    const as = (d: DayEntry | undefined) => storedForm(d, prevWeight, habits);
    const ours = as(applyForm({ date, updatedAt: "" }, as(undefined), base.current, opt) ?? undefined);
    const before = base.current, take = (form: DayFormState) => takeStored(as(was), as(entry), before, form, ours, start.current);
    const got = take(fRef.current);
    base.current = got.base;
    if (got.form === fRef.current) return;
    const drawn = fRef.current;
    fRef.current = got.form;
    // A tap may be on its way that isn't drawn yet: it must survive too.
    setF((p) => (p === drawn ? got.form : take(p).form));
    onTaken(got.form, drawn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry]);

  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (fRef.current !== f) { fRef.current = f; dirty.current = true; }
    if (!dirty.current) return;
    const id = setTimeout(() => void persist(), 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);
  // Leaving the screen, or the app, saves what is pending: the phone may close a hidden app
  // before the short wait after the last tap is over.
  const persistRef = useRef(persist);
  persistRef.current = persist;
  useEffect(() => {
    const flush = () => { if (document.visibilityState === "hidden") void persistRef.current(); };
    const out = () => void persistRef.current();
    document.addEventListener("visibilitychange", flush);
    window.addEventListener("pagehide", out);
    return () => { document.removeEventListener("visibilitychange", flush); window.removeEventListener("pagehide", out); out(); };
  }, []);

  return { savedAt, saveErr };
}
