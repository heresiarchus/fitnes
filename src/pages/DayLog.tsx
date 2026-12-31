import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChipScale } from "../components/ChipScale";
import { AnswersTrail } from "../components/AnswersTrail";
import { AccountWarning } from "../components/AccountWarning";
import { ask } from "../components/Ask";
import { Card } from "../components/Card";
import { DayDial, type TimeOf } from "../components/DayDial";
import { DiaryAdd, DiaryList } from "../components/Diary";
import { SamsungLine } from "../components/SamsungLine";
import { ScaleButton } from "../components/ScaleButton";
import { ChipScale as Scale } from "../components/ChipScale";
import { HabitMarker } from "../components/HabitMarker";
import { ModePicker } from "../components/ModePicker";
import { Stepper } from "../components/Stepper";
import { WeightPicker } from "../components/WeightPicker";
import { YesterdayCard } from "../components/Yesterday";
import { useHour, useOpenedDay, useToday } from "../clock";
import { deleteDay, deleteItem, saveItem, updateDay, useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { andList } from "../i18n/plural";
import { addDays, daysBetween, ddmm, iso, parseIso } from "../lib/date";
import { applyForm, carriedOver, type DayFormState, emptySickBp, emptyTemp, fromFormState, markFromRow, rowFromMark, storedForm, takeStored, type SetRow, sickBpOf, stampRow, tempOf, toFormState } from "../lib/dayForm";
import { byTime } from "../lib/illness";
import { sameDay } from "../lib/merge";
import { fmtKg, num } from "../lib/format";
import { activeHabits, habitAnswered, markOf } from "../lib/habits";
import { type Block, type BlockId, blocksOf, dayAsks, habitField, required, shown, written } from "../lib/layout";
import { dueName } from "../lib/due";
import { forDay } from "../lib/modes";
import { lastStrengthFor, previousBp, previousWeight, previousWorkout } from "../lib/stats";
import type { BpSlot, BuiltInField, DayEntry, DaysMap, FieldId, Flag, Habit, PainArea, Settings, SourceKey, Symptom } from "../lib/types";
import { fromWatch, SOURCE_KEYS } from "../lib/types";
import { BP_SLOTS, DAY_TYPES, EXERCISES, FLAGS, HEART_FLAGS, PAIN_AREAS, SYMPTOMS } from "../lib/types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CARDIO = ["bike", "pool", "elliptical", "rower", "cycle", "run"] as const;
const WALK_QUICK = [10, 15, 20, 30, 45, 60];
const PAIN = Array.from({ length: 11 }, (_, i) => i);

export function DayLog({ days, settings }: { days: DaysMap; settings: Settings }) {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const { day: opened, follow } = useOpenedDay();
  const q = params.get("date");
  const asked = q && DATE_RE.test(q) && q <= today ? q : null;
  const date = asked ?? opened;
  // Midnight doesn't pull the page from under someone who is still writing: it stays on the day
  // it was opened on (now named in the address, like any past day) and says so. Coming back
  // to the app later opens the new day.
  const [rolled, setRolled] = useState<string | null>(null);
  useEffect(() => {
    if (!asked && opened !== today) { setRolled(opened); setParams({ date: opened }, { replace: true }); }
    else if (rolled && rolled !== opened && asked === rolled) { setRolled(null); setParams({}, { replace: true }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, opened, today]);
  // Keyed by date: switching dates remounts the form with that day's data,
  // while live DB updates for the same date don't wipe unsaved edits.
  return (
    <DayForm key={date} date={date} today={today} entry={days[date]} days={days} settings={settings}
      rolled={rolled === date && date !== today} goTo={params.get("at")}
      onDate={(d) => { setRolled(null); if (d === today) follow(); setParams(d === today ? {} : { date: d }, { replace: true }); }} />
  );
}

interface FormProps {
  date: string;
  today: string;
  entry: DayEntry | undefined;
  days: DaysMap;
  settings: Settings;
  /** Midnight passed while this day's form was open. */
  rolled: boolean;
  /** The part to open at: "weight" or "evening" (the icon's quick actions). */
  goTo: string | null;
  onDate: (d: string) => void;
}

const EVENING_HOUR = 17;

function cardioKindOf(what: string, t: (k: MessageKey) => string, hasMinutes: boolean): string {
  const w = what.trim().toLowerCase();
  for (const k of CARDIO) if (w === t(`cardio.${k}` as MessageKey).toLowerCase()) return k;
  return w || hasMinutes ? "other" : "";
}

/** Brings a part of the form up once it is drawn; the drawings above it get their height a little later. */
function useGoTo(part: string | null) {
  useEffect(() => {
    if (!part) return;
    let on = true, tries = 0;
    const go = () => { if (on && tries++ < 6) { document.getElementById("day-" + part)?.scrollIntoView({ block: "start" }); setTimeout(go, 80); } };
    const stop = () => { on = false; };
    go();
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    return () => { stop(); window.removeEventListener("touchstart", stop); window.removeEventListener("wheel", stop); };
  }, [part]);
}

function DayForm({ date, today, entry, days, settings: usual, rolled, goTo, onDate }: FormProps) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  useGoTo(goTo);
  const prevW = previousWeight(days, date);
  // The person's own questions: those asked on this day, and those put away since but answered on it.
  // The record as this day's set has it. What was answered stays on the page, whatever the set.
  const questions = (s: Settings, given: (h: Habit) => boolean) => { const active = new Set(activeHabits(s.habits, date)); return s.habits.filter((h) => active.has(h) || (!h.gone && given(h))); };
  const diary = useItems("diary");
  const [f, setF] = useState<DayFormState>(() => toFormState(entry, usual.phase === "1" ? "light" : "moderate", prevW?.weight ?? null, questions(forDay(usual, date, entry), (h) => !!markOf(entry, h.id)), carriedOver(days, date)));
  const settings = forDay(usual, date, { dayType: f.dayType || undefined });
  const habits = questions(settings, (h) => !!markOf(entry, h.id) || !!(f.habits[h.id] && markFromRow(h, f.habits[h.id])));
  const nowHm = () => new Date().toTimeString().slice(0, 5);
  /** Confirms the weight; for today's entry also notes the time of the weigh-in. */
  const weighed = (p: DayFormState, weight: string): DayFormState => ({ ...p, weight, weightChoice: "yes", weightTime: p.weightTime || (date === today ? nowHm() : "") });
  const [cardioKind, setCardioKind] = useState(() => cardioKindOf(entry?.cardioWhat ?? "", t, entry?.cardioMin != null));
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState("");
  const watch: SourceKey[] = SOURCE_KEYS.filter((k) => fromWatch(settings, k));
  const isWatch = (k: SourceKey) => watch.includes(k);
  const bpOpen = !!entry?.bp;
  const lastWorkout = previousWorkout(days, date);
  const lastBp = previousBp(days, date);

  const set = <K extends keyof DayFormState>(k: K, v: DayFormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const setEx = (id: string, k: keyof SetRow, v: string) => setF((p) => ({ ...p, ex: { ...p.ex, [id]: { ...p.ex[id], [k]: v } } }));
  const setCustom = (i: number, k: "name" | keyof SetRow, v: string) => setF((p) => ({ ...p, custom: p.custom.map((x, j) => (j === i ? { ...x, [k]: v } : x)) }));
  const setBp = (slot: BpSlot, k: "sys" | "dia" | "pulse", v: string) => setF((p) => ({ ...p, bp: { ...p.bp, [slot]: { ...p.bp[slot], [k]: v } } }));
  const setPain = (a: PainArea, v: string) => setF((p) => ({ ...p, pain: { ...p.pain, [a]: v } }));
  const toggleFlag = (fl: Flag) => setF((p) => {
    const off = p.flags.includes(fl);
    // The night episode is asked under palpitations: unticking them drops it too.
    const night = fl === "palp" && off ? { nightEpisode: "" as const, episodeNote: "" } : {};
    return { ...p, ok: false, ...night, flags: off ? p.flags.filter((x) => x !== fl) : [...p.flags, fl] };
  });
  const toggleSymptom = (x: Symptom) => setF((p) => ({ ...p, symptoms: p.symptoms.includes(x) ? p.symptoms.filter((y) => y !== x) : [...p.symptoms, x] }));
  /** Notes the time of a reading taken today, unless one is already set. */
  const stamp = (time: string) => time || (date === today ? nowHm() : "");
  const illData = f.temps.length > 0 || f.sickBps.length > 0 || !!tempOf(f.tempNew) || !!sickBpOf(f.bpNew) || f.symptoms.length > 0 || !!f.symptomsOther.trim();
  /** Adds the typed reading to the day's list, timed now (for today) unless a time was set. */
  function addTemp() {
    setF((p) => {
      const r = { ...p.tempNew, time: stamp(p.tempNew.time) };
      return tempOf(r) ? { ...p, temps: [...p.temps, r].sort(byTime), tempNew: emptyTemp() } : p;
    });
  }
  function addSickBp() {
    setF((p) => {
      const r = { ...p.bpNew, time: stamp(p.bpNew.time) };
      return sickBpOf(r) ? { ...p, sickBps: [...p.sickBps, r].sort(byTime), bpNew: emptySickBp() } : p;
    });
  }
  const dropReading = async (k: "temps" | "sickBps", i: number, what: string) => {
    if (await ask({ title: t("ill.removeConfirm"), text: what, yes: t("common.delete") })) setF((p) => ({ ...p, [k]: p[k].filter((_, j) => j !== i) }));
  };
  const lastTemp = tempOf(f.temps[f.temps.length - 1] ?? emptyTemp());
  const lastSickBp = f.sickBps.length ? sickBpOf(f.sickBps[f.sickBps.length - 1]) : null;
  const dec = (v: string) => (lang === "uk" ? v.replace(".", ",") : v);
  const painData = PAIN_AREAS.some((a) => f.pain[a] !== "") || f.flags.length > 0 || f.nightEpisode === "yes";
  // Unticking a block with something written in it asks first, then clears it.
  async function toggleIll() {
    if (f.ill && illData && !(await ask({ title: t("ill.clearQ"), text: t("ill.clearText"), yes: t("form.clearYes") }))) return;
    setF((p) => (p.ill
      ? { ...p, ill: false, temps: [], tempNew: emptyTemp(), sickBps: [], bpNew: emptySickBp(), symptoms: [], symptomsOther: "" }
      : { ...p, ill: true }));
  }
  async function togglePain() {
    if (f.painOn && painData && !(await ask({ title: t("pain.clearQ"), text: t("pain.clearText"), yes: t("form.clearYes") }))) return;
    setF((p) => (p.painOn
      ? { ...p, painOn: false, pain: { foot: "", back: "", shoulder: "" }, flags: [], nightEpisode: "", episodeNote: "" }
      : { ...p, painOn: true }));
  }
  const watchWeight = isWatch("weight") && entry?.weight != null;
  const hour = useHour();
  const evening = date < today || hour >= EVENING_HOUR;
  const hasDiary = (diary ?? []).some((x) => x.date === date);
  const opt = { habits, watch, labels: { walk: t("cal.day.walk").toLowerCase(), strength: t("cal.day.strength").toLowerCase(), min: t("common.min"), auto: t("habit.auto") } };
  /** The day as the form has it now, saved or not: what is due is counted from it. */
  const draft = fromFormState(date, f, new Date(), { ...opt, keep: entry }) ?? undefined;
  // While the diary is loading it isn't counted as missing.
  // The same things the evening check and the morning after ask about: "all done" here means nothing is asked later.
  const { asked, missing } = dayAsks(usual, date, draft, diary === undefined || hasDiary);
  const left = missing.filter((id) => evening || id === "weight" || id === "bpAm")
    .map((id) => (id.startsWith("habit:") ? `«${habits.find((h) => habitField(h) === id)?.title}»` : dueName({ kind: "field", id: id as BuiltInField }, t)));
  /** A field put away in the settings is still shown on a day that has it written down. */
  const own = new Map<FieldId, Habit>(habits.map((h) => [habitField(h), h]));
  const vis = (id: FieldId) => (id.startsWith("habit:") ? own.has(id) : shown(settings, id) || written(id as BuiltInField, entry));
  // The evening's own answers, whatever the time: the card's tick shows only when all are given.
  const blocks = blocksOf(settings), eveningIds = blocks.find((b) => b.id === "evening")!.fields;
  const eveningAsked = eveningIds.some((id) => asked.includes(id)), eveningLeft = eveningIds.some((id) => missing.includes(id));

  const [openEx, setOpenEx] = useState<string | null>(null);
  /** "2×15 · 7,5 кг" */
  const summary = (sets: string, reps: string, kg: string) =>
    reps ? `${sets || 1}×${reps}${kg ? ` · ${lang === "uk" ? kg.replace(".", ",") : kg} ${t("common.kg")}` : ""}` : "";
  const heart = HEART_FLAGS.some((x) => f.flags.includes(x));
  const foot = f.flags.includes("foot");

  function repeatWorkout() {
    if (!lastWorkout?.strength) return;
    setF((p) => {
      const ex = { ...p.ex };
      const custom = [...p.custom];
      for (const it of lastWorkout.strength!) {
        const row = { sets: String(it.sets), reps: String(it.reps), kg: it.kg == null ? "" : String(it.kg) };
        if (it.id && it.id in ex) { if (!ex[it.id].reps) ex[it.id] = row; }
        else if (it.name && !custom.some((c) => c.name.trim() === it.name)) custom.push({ key: Date.now() + custom.length, name: it.name, ...row });
      }
      return { ...p, ex, custom };
    });
  }

  function pickCardio(kind: string) {
    setCardioKind(kind);
    if (kind === "") setF((p) => ({ ...p, cardio: "", cardioWhat: "" }));
    else if (kind === "other") set("cardioWhat", "");
    else set("cardioWhat", t(`cardio.${kind}` as MessageKey));
  }

  // Autosave: every change is written shortly after it is made; nothing waits for an evening "save".
  // Only what was changed here is written: `base` is the form as the stored day has it, so answers
  // given meanwhile on another device, or numbers from the watch, are never written over.
  const fRef = useRef(f);
  const base = useRef<DayFormState>(null as unknown as DayFormState);
  base.current ??= storedForm(entry, prevW?.weight ?? null, habits);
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
    const as = (d: DayEntry | undefined) => storedForm(d, prevW?.weight ?? null, habits);
    const ours = as(applyForm({ date, updatedAt: "" }, as(undefined), base.current, opt) ?? undefined);
    const before = base.current, take = (form: DayFormState) => takeStored(as(was), as(entry), before, form, ours, start.current);
    const got = take(fRef.current);
    base.current = got.base;
    if (got.form === fRef.current) return;
    const drawn = fRef.current;
    fRef.current = got.form;
    // A tap may be on its way that isn't drawn yet: it must survive too.
    setF((p) => (p === drawn ? got.form : take(p).form));
    if (got.form.cardioWhat !== drawn.cardioWhat || got.form.cardio !== drawn.cardio) setCardioKind(cardioKindOf(got.form.cardioWhat, t, got.form.cardio !== ""));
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

  async function onDelete() {
    if (!(await ask({ title: t("form.deleteConfirm", { d: ddmm(date) }), text: t("form.deleteText"), yes: t("common.delete") }))) return;
    await deleteDay(date);
    navigate("/history");
  }

  // Times from the watch are the watch's; those noted by the app itself can be corrected.
  const canEditTime = (x: TimeOf) => {
    if (x.kind === "weight") return !watchWeight && f.weightChoice === "yes";
    const row = f.habits[x.id];
    return !!row && (row.status !== "" || row.value !== "");
  };
  const setTime = (x: TimeOf, time: string) => setF((p) => {
    if (x.kind === "weight") return { ...p, weightTime: time };
    const { at: _, ...row } = p.habits[x.id];
    return { ...p, habits: { ...p.habits, [x.id]: time ? { ...row, at: time } : row } };
  });

  const shift = (n: number) => onDate(iso(addDays(parseIso(date), n)));
  const dateLabel = (() => {
    const d = parseIso(date);
    // The year only where the day alone could be taken for another one; there the weekday gives it room.
    const far = date.slice(0, 4) !== today.slice(0, 4) && daysBetween(date, today) > 180;
    const text = d.toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", far ? { day: "numeric", month: "short", year: "numeric" } : { weekday: "short", day: "numeric", month: lang === "uk" ? "long" : "short" });
    const rel = date === today ? t("form.todayLabel") : date === iso(addDays(parseIso(today), -1)) ? t("form.yesterday") : null;
    return { rel, text };
  })();

  const todayDiary = (diary ?? []).filter((x) => x.date === date);
  const ownIn = (b: Block | undefined) => (b?.fields ?? []).map((id) => own.get(id)).filter((h) => h != null);
  const habitList = ownIn(blocks.find((b) => b.id === "habits")), habitsDone = habitList.filter((h) => habitAnswered(draft, h)).length;
  const answers = { done: asked.length - missing.length, total: asked.length }, closed = asked.length > 0 && !missing.length;
  const saved = saveErr || (savedAt && t("day.saved", { t: savedAt }));
  const strengthDone = EXERCISES.filter((id) => f.ex[id].reps).length + f.custom.filter((c) => c.reps).length;
  const bpCount = BP_SLOTS.filter((sl) => f.bp[sl].sys && f.bp[sl].dia).length;
  const okChip = (text: string) => ({ text, tone: "ok" as const });
  const todoChip = (text: string) => ({ text, tone: "todo" as const });

  /** One of the person's own questions, wherever on the page it is. */
  const ownField = (h: Habit) => (
    <div key={h.id} id={`day-${habitField(h)}`} className="own-field">
      <HabitMarker habit={h} row={f.habits[h.id] ?? rowFromMark(undefined)} skip={asked.includes(habitField(h))}
        onChange={(row) => setF((p) => ({ ...p, habits: { ...p.habits, [h.id]: stampRow(p.habits[h.id], row, date) } }))} />
    </div>
  );

  const eveningField: Partial<Record<FieldId, ReactNode>> = {
    feel: <>
        <span className="sub-h">{t("form.feel")}</span>
        <ChipScale value={f.feel} onChange={(v) => set("feel", v)} values={[1, 2, 3, 4, 5]} label={t("form.feel")} clearable={false} />
        <div className="scale-ends"><span>{t("form.feel.1")}</span><span>{t("form.feel.5")}</span></div>
    </>,
    energyAm: <div className="field"><span>{t("ctx.energyAm")}</span><Scale value={f.energyAm} onChange={(v) => set("energyAm", v)} values={[1, 2, 3, 4, 5]} label={t("ctx.energyAm")} /></div>,
    energyPm: <div className="field"><span>{t("ctx.energyPm")}</span><Scale value={f.energyPm} onChange={(v) => set("energyPm", v)} values={[1, 2, 3, 4, 5]} label={t("ctx.energyPm")} /></div>,
    dayType: (
        <label className="field"><span>{t("ctx.dayType")}</span>
          <select value={f.dayType} onChange={(e) => set("dayType", e.target.value as DayFormState["dayType"])}>
            <option value="">{t("ctx.dayType.none")}</option>
            {DAY_TYPES.map((k) => <option key={k} value={k}>{t(`ctx.dayType.${k}` as MessageKey)}</option>)}
          </select>
        </label>
    ),
    partner: (
        <div className="field"><span>{t("ctx.partner")}</span>
          <div className="seg full" role="radiogroup" aria-label={t("ctx.partner")}>
            {(["yes", "no"] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={f.partnerHere === v} className={f.partnerHere === v ? "on" : ""} onClick={() => set("partnerHere", f.partnerHere === v ? "" : v)}>{t(v === "yes" ? "ctx.yes" : "ctx.no")}</button>
            ))}
          </div>
        </div>
    ),
    diary: <>
        <span className="sub-h">{t("diary.title")}</span>
        <DiaryList entries={todayDiary} showDate={false} />
        <DiaryAdd date={date} compact />
    </>,
    note: (
        <label className="field"><span>{t("form.note")}</span>
          <textarea className="short" maxLength={1000} value={f.note} placeholder={t("form.notePh")} onChange={(e) => set("note", e.target.value)} />
        </label>
    ),
    ill: <div className="checks"><label><input type="checkbox" checked={f.ill} onChange={toggleIll} /> {t("ill.toggle")}</label></div>,
    pain: <div className="checks"><label><input type="checkbox" checked={f.painOn} onChange={togglePain} /> {t("form.body")}</label></div>,
  };
  const manualSteps = !isWatch("steps") && vis("steps"), manualMoves = !isWatch("exercise") && vis("workouts");
  const bpAsked = asked.includes("bpAm") || (evening && asked.includes("bpPm"));
  const bpSlots = BP_SLOTS.filter((sl) => vis(sl[0] === "m" ? "bpAm" : "bpPm"));
  const block: Record<BlockId, ReactNode> = {
    weight: !isWatch("weight") && vis("weight") && (
        <Card id="day-weight" icon="weight" title={t("form.weight")}
          status={f.weightChoice === "yes" ? okChip(`${fmtKg(num(f.weight), lang)} ${t("common.kg")}`) : f.weightChoice === "no" ? okChip(t("form.noWeightChosen")) : required(settings, "weight", date, draft) ? todoChip(t("form.required")) : undefined}>
          <div className={"weight-box" + (f.weightChoice === "yes" ? "" : " pending")}>
            <WeightPicker value={f.weight} onChange={(v) => setF((p) => weighed(p, v))} />
            <div className="weight-side">
              {f.weightChoice === "pending" ? (
                <div className="pill-row">
                  {prevW && <button type="button" className="primary compact" onClick={() => setF((p) => weighed(p, p.weight || String(prevW.weight)))}>{t("form.weightSame")} {fmtKg(num(f.weight) ?? prevW.weight, lang)}</button>}
                  <button type="button" className="pill" onClick={() => set("weightChoice", "no")}>{t("form.weightRemove")}</button>
                </div>
              ) : (
                <div className="pill-row">
                  {f.weightChoice === "yes"
                    ? <button type="button" className="pill" onClick={() => set("weightChoice", "no")}>{t("form.weightRemove")}</button>
                    : <button type="button" className="pill" onClick={() => setF((p) => weighed(p, p.weight))}>{t("form.weighAfterAll")}</button>}
                </div>
              )}
              <ScaleButton onWeight={(kg) => setF((p) => weighed(p, String(kg)))} />
              <div className="seg full" role="radiogroup" aria-label={t("form.weightCond")}>
                {(["morning", "other"] as const).map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={f.weightCond === c} className={f.weightCond === c ? "on" : ""} onClick={() => set("weightCond", c)}>{t(c === "morning" ? "form.cond.morning" : "form.cond.other")}</button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      ),
    habits: habitList.length > 0 && (
        <Card icon="habits" title={t("habit.title")} status={habitsDone === habitList.length ? okChip("✓") : todoChip(`${habitsDone}/${habitList.length}`)}>
          {habitList.map(ownField)}
        </Card>
      ),
    watch: (manualSteps || manualMoves) && (
        <Card icon="move" title={t("form.cardioBlock")}>
          {manualSteps && (
            <div className="field"><span>{t("form.steps")}</span>
              <Stepper value={f.steps} onChange={(v) => set("steps", v)} step={500} max={100000} label={t("form.steps")} />
            </div>
          )}
          {manualMoves && (
            <>
              <div className="field"><span>{t("form.walk")}</span>
                <Stepper value={f.walk} onChange={(v) => set("walk", v)} step={5} max={600} label={t("form.walk")} />
              </div>
              <ChipScale value={f.walk} onChange={(v) => set("walk", v)} values={WALK_QUICK} label={t("form.walk")} />
              <div className="seg full" role="radiogroup" aria-label={t("form.walkInt")}>
                {(["light", "moderate"] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={f.walkInt === k} className={f.walkInt === k ? "on" : ""} onClick={() => set("walkInt", f.walkInt === k ? "" : k)}>{t(`form.pace.${k}` as MessageKey)}</button>
                ))}
              </div>
              <div className="fields">
                <label className="field"><span>{t("form.cardioType")}</span>
                  <select value={cardioKind} onChange={(e) => pickCardio(e.target.value)}>
                    <option value="">{t("form.cardioNone")}</option>
                    {CARDIO.map((k) => <option key={k} value={k}>{t(`cardio.${k}` as MessageKey)}</option>)}
                    <option value="other">{t("cardio.other")}</option>
                  </select>
                </label>
                {cardioKind !== "" && (
                  <div className="field"><span>{t("form.cardioMin")}</span>
                    <Stepper value={f.cardio} onChange={(v) => set("cardio", v)} step={5} max={600} label={t("form.cardio")} />
                  </div>
                )}
                {cardioKind === "other" && (
                  <label className="field"><span>{t("form.cardioWhat")}</span>
                    <input type="text" maxLength={60} value={f.cardioWhat} placeholder={t("form.cardioOtherPh")} onChange={(e) => set("cardioWhat", e.target.value)} />
                  </label>
                )}
              </div>
            </>
          )}
        </Card>
      ),
    strength: vis("strength") && (
        <Card icon="strength" title={t("form.strength")} fold open={strengthDone > 0 || asked.includes("strength")} status={strengthDone ? okChip(String(strengthDone)) : missing.includes("strength") ? todoChip(t("form.required")) : undefined}>
        {lastWorkout && (
          <div className="pill-row"><button type="button" className="pill" onClick={repeatWorkout}>↻ {t("form.repeatWorkout", { d: ddmm(lastWorkout.date) })}</button></div>
        )}
        <div className="ex-list">
          {EXERCISES.map((id) => {
            const name = t(`ex.${id}` as MessageKey);
            const hint = t(`ex.${id}.hint` as MessageKey);
            const last = lastStrengthFor(days, id, date);
            const row = f.ex[id];
            const now = summary(row.sets, row.reps, row.kg);
            const before = last ? summary(String(last.sets), String(last.reps), last.kg == null ? "" : String(last.kg)) : "";
            return (
              <details className={"ex-card" + (row.reps ? " done" : "")} key={id} open={openEx === id} onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; setOpenEx((cur) => (o ? id : cur === id ? null : cur)); }}>
                <summary>
                  <span className="ex-name"><b>{name}</b>{hint && <small>{hint}</small>}</span>
                  <span className={"ex-sum" + (now ? " set" : "")}>{now || before || "+"}</span>
                </summary>
                <div className="ex-steps">
                  <div><span>{t("form.sets")}</span><Stepper value={row.sets} onChange={(v) => setEx(id, "sets", v)} step={1} max={10} start={last?.sets} label={`${name}: ${t("form.sets")}`} /></div>
                  <div><span>{t("form.reps")}</span><Stepper value={row.reps} onChange={(v) => setEx(id, "reps", v)} step={1} max={200} start={last?.reps} label={`${name}: ${t("form.reps")}`} /></div>
                  <div><span>{t("form.kg")}</span><Stepper value={row.kg} onChange={(v) => setEx(id, "kg", v)} step={0.5} max={200} decimals={1} inputMode="decimal" start={last?.kg} label={`${name}: ${t("form.kg")}`} /></div>
                </div>
              </details>
            );
          })}
          {f.custom.map((c, i) => (
            <div className={"ex-card custom" + (c.reps ? " done" : "")} key={c.key}>
              <div className="ex-name"><input type="text" maxLength={60} placeholder={t("form.customName")} aria-label={t("form.customName")} value={c.name} onChange={(e) => setCustom(i, "name", e.target.value)} /></div>
              <div className="ex-steps">
                <div><span>{t("form.sets")}</span><Stepper value={c.sets} onChange={(v) => setCustom(i, "sets", v)} step={1} max={10} label={t("form.sets")} /></div>
                <div><span>{t("form.reps")}</span><Stepper value={c.reps} onChange={(v) => setCustom(i, "reps", v)} step={1} max={200} label={t("form.reps")} /></div>
                <div><span>{t("form.kg")}</span><Stepper value={c.kg} onChange={(v) => setCustom(i, "kg", v)} step={0.5} max={200} decimals={1} inputMode="decimal" label={t("form.kg")} /></div>
              </div>
            </div>
          ))}
        </div>
        <button type="button" className="link" onClick={() => set("custom", [...f.custom, { key: Date.now(), name: "", sets: "", reps: "", kg: "" }])}>{t("form.addCustom")}</button>
      </Card>
      ),
    bp: !isWatch("bp") && bpSlots.length > 0 && (
        <Card icon="heart" title={t("form.bp")} fold open={bpOpen || bpAsked} status={missing.includes("bpAm") || missing.includes("bpPm") ? todoChip(t("form.required")) : bpCount ? okChip(String(bpCount)) : undefined}>
          <div className="bp-list">
            {bpSlots.map((slot) => {
              const label = t(`form.bp.${slot}` as MessageKey);
              const r = f.bp[slot];
              const prev = lastBp?.[slot] ?? lastBp?.m1 ?? lastBp?.e1;
              return (
                <div className="bp-card" key={slot}>
                  <b>{label}</b>
                  <div className="ex-steps">
                    <div><span>{t("form.bpSys")}</span><Stepper value={r.sys} onChange={(v) => setBp(slot, "sys", v)} step={1} min={60} max={260} start={prev?.sys ?? 120} label={`${label}: ${t("form.bpSys")}`} /></div>
                    <div><span>{t("form.bpDia")}</span><Stepper value={r.dia} onChange={(v) => setBp(slot, "dia", v)} step={1} min={30} max={180} start={prev?.dia ?? 80} label={`${label}: ${t("form.bpDia")}`} /></div>
                    <div><span>{t("form.bpPulse")}</span><Stepper value={r.pulse} onChange={(v) => setBp(slot, "pulse", v)} step={1} min={30} max={220} start={prev?.pulse ?? 70} label={`${label}: ${t("form.bpPulse")}`} /></div>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="status" style={{ margin: 0 }}>{t("form.bpHint")}</p>
        </Card>
      ),
    evening: eveningIds.some(vis) && (
        <Card id="day-evening" icon="moon" title={t("day.evening")} fold open={evening || goTo === "evening" || eveningIds.includes(goTo as FieldId) || !!f.feel || todayDiary.length > 0 || f.ill || f.painOn}
        status={eveningAsked && !eveningLeft ? okChip("✓") : evening && eveningLeft ? todoChip(t("form.required")) : undefined}>
        {eveningIds.filter(vis).map((id) => (own.has(id) ? ownField(own.get(id)!) : <Fragment key={id}>{eveningField[id]}</Fragment>))}
      </Card>
      ),
  };

  return (
    <>
      {date === today && <YesterdayCard days={days} settings={usual} />}
      <section className="block day-top">
        <AnswersTrail date={date} {...answers} ill={f.ill} type={f.dayType || undefined} pair={f.partnerHere === "yes"} />
        {rolled && (
          <div className="rolled" role="status">
            <span>{t("day.rolled")}</span>
            <button type="button" className="compact" onClick={() => onDate(today)}>{t("day.toToday")}</button>
          </div>
        )}
        <div className="pnav">
          <button type="button" aria-label={t("form.prevDay")} onClick={() => shift(-1)}>‹</button>
          <div className="pnav-mid">
            {/* Readable date on top; the invisible date input underneath opens the calendar on tap. */}
            <label className="date-pick">
              <span>{dateLabel.rel && <small>{dateLabel.rel}</small>}{dateLabel.text}</span>
              <input type="date" aria-label={t("form.date")} value={date} max={today} onChange={(e) => e.target.value && onDate(e.target.value)}
                onClick={(e) => { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.(); } catch { /* not allowed here */ } }} />
            </label>
            {date !== today && <button type="button" className="link" onClick={() => onDate(today)}>{t("form.today")}</button>}
          </div>
          <button type="button" aria-label={t("form.nextDay")} onClick={() => shift(1)} disabled={date >= today}>›</button>
        </div>
        {/* A closed day has its stamp above; here only whether the last change was saved. */}
        {closed ? saved && <p className={"day-left" + (saveErr ? " err" : " done")}>{saved}</p> : (
          <p className={"day-left" + (left.length ? "" : " done")}>
            {left.length ? t("day.left", { list: andList(left, lang) }) : missing.length ? t("day.morningDone") : t("day.allDone")}
            {saved && <small className={saveErr ? "err" : ""}>{saved}</small>}
          </p>
        )}
        <SamsungLine entry={entry} settings={settings} onNoWeight={() => set("weightChoice", "no")} />
      </section>
      <AccountWarning />
      {!!usual.modes?.length && <section className="block"><ModePicker settings={usual} date={date} day={draft} /></section>}

      {blocks.map((b) => {
        if (b.title == null) return <Fragment key={b.id}>{block[b.id as BlockId]}</Fragment>;
        const list = ownIn(b);
        return list.length > 0 && (
          <Card key={b.id} icon="own" title={b.title} status={b.fields.some((id) => missing.includes(id)) ? (evening ? todoChip(t("form.required")) : undefined) : list.every((h) => habitAnswered(draft, h)) ? okChip("✓") : undefined}>
            {list.map(ownField)}
          </Card>
        );
      })}

      {f.ill && (
        <Card icon="ill" title={t("ill.title")} sub={t("ill.sub")}>
          <span className="sub-h">{t("ill.temp")}</span>
          {f.temps.length > 0 && (
            <ul className="readings">
              {f.temps.map((r, i) => (
                <li key={`${i}-${r.time}-${r.value}`}>
                  <span>{r.time || "—"}</span><b>{dec(r.value)} °C</b>
                  <button type="button" className="link" aria-label={t("common.delete")} onClick={() => dropReading("temps", i, `${r.time ? r.time + " · " : ""}${dec(r.value)} °C`)}>✕</button>
                </li>
              ))}
            </ul>
          )}
          <Stepper value={f.tempNew.value} onChange={(v) => setF((p) => ({ ...p, tempNew: { value: v, time: stamp(p.tempNew.time) } }))}
            step={0.1} min={34} max={42} start={lastTemp?.value ?? 36.6} decimals={1} inputMode="decimal" label={t("ill.temp")} />
          <div className="ill-add">
            <label className="field"><span>{t("ill.time")}</span><input type="time" value={f.tempNew.time} onChange={(e) => setF((p) => ({ ...p, tempNew: { ...p.tempNew, time: e.target.value } }))} /></label>
            <button type="button" className="primary compact" disabled={!tempOf(f.tempNew)} onClick={addTemp}>{t("ill.add")}</button>
          </div>
          <span className="sub-h">{t("ill.bp")}</span>
          {f.sickBps.length > 0 && (
            <ul className="readings">
              {f.sickBps.map((r, i) => (
                <li key={`${i}-${r.time}-${r.sys}-${r.dia}-${r.pulse}`}>
                  <span>{r.time || "—"}</span>
                  <b>{r.sys || "—"}/{r.dia || "—"}{r.pulse && <small> · {t("form.bpPulse").toLowerCase()} {r.pulse}</small>}</b>
                  <button type="button" className="link" aria-label={t("common.delete")} onClick={() => dropReading("sickBps", i, `${r.time ? r.time + " · " : ""}${r.sys || "—"}/${r.dia || "—"}`)}>✕</button>
                </li>
              ))}
            </ul>
          )}
          <div className="ex-steps">
            {(["sys", "dia", "pulse"] as const).map((k) => (
              <div key={k}><span>{t(k === "sys" ? "form.bpSys" : k === "dia" ? "form.bpDia" : "form.bpPulse")}</span>
                <Stepper value={f.bpNew[k]} onChange={(v) => setF((p) => ({ ...p, bpNew: { ...p.bpNew, [k]: v, time: stamp(p.bpNew.time) } }))} step={1}
                  min={k === "sys" ? 60 : 30} max={k === "sys" ? 260 : k === "dia" ? 180 : 220}
                  start={lastSickBp?.[k] ?? (k === "sys" ? 120 : k === "dia" ? 80 : 70)}
                  label={`${t("ill.bp")}: ${t(k === "sys" ? "form.bpSys" : k === "dia" ? "form.bpDia" : "form.bpPulse")}`} />
              </div>
            ))}
          </div>
          <div className="ill-add">
            <label className="field"><span>{t("ill.time")}</span><input type="time" value={f.bpNew.time} onChange={(e) => setF((p) => ({ ...p, bpNew: { ...p.bpNew, time: e.target.value } }))} /></label>
            <button type="button" className="primary compact" disabled={!sickBpOf(f.bpNew)} onClick={addSickBp}>{t("ill.add")}</button>
          </div>
          <span className="sub-h">{t("ill.symptoms")}</span>
          <div className="checks">
            {SYMPTOMS.map((x) => (
              <label key={x}><input type="checkbox" checked={f.symptoms.includes(x)} onChange={() => toggleSymptom(x)} /> {t(`ill.sym.${x}` as MessageKey)}</label>
            ))}
          </div>
          <label className="field"><span>{t("ill.other")}</span>
            <input type="text" maxLength={200} value={f.symptomsOther} placeholder={t("ill.otherPh")} onChange={(e) => set("symptomsOther", e.target.value)} />
          </label>
        </Card>
      )}

      {f.painOn && (
        <Card icon="pain" title={t("form.body")}>
          {PAIN_AREAS.map((a) => (
            <div className="field" key={a}>
              <span>{t(`form.pain.${a}` as MessageKey)}</span>
              <ChipScale value={f.pain[a]} onChange={(v) => setPain(a, v)} values={PAIN} label={t(`form.pain.${a}` as MessageKey)} />
            </div>
          ))}
          <div className="checks">
            {FLAGS.map((fl) => (
              <Fragment key={fl}>
                <label><input type="checkbox" checked={f.flags.includes(fl)} onChange={() => toggleFlag(fl)} /> {t(`form.flag.${fl}` as MessageKey)}</label>
                {fl === "palp" && f.flags.includes("palp") && (
                  <div className="sub-checks">
                    <label><input type="checkbox" checked={f.nightEpisode === "yes"} onChange={() => setF((p) => ({ ...p, nightEpisode: p.nightEpisode === "yes" ? "" : "yes", episodeNote: p.nightEpisode === "yes" ? "" : p.episodeNote }))} /> {t("form.flag.palpNight")}</label>
                    {f.nightEpisode === "yes" && (
                      <input type="text" maxLength={200} placeholder={t("ctx.episodeNote")} aria-label={t("ctx.episodeNote")} value={f.episodeNote} onChange={(e) => set("episodeNote", e.target.value)} />
                    )}
                  </div>
                )}
              </Fragment>
            ))}
          </div>
          {heart && <div className="alert" role="alert"><b>{t("form.alertHeartTitle")}</b> {t("form.alertHeart")}</div>}
          {foot && <div className="alert" role="alert"><b>{t("form.alertFootTitle")}</b> {t("form.alertFoot")}</div>}
        </Card>
      )}

      <DayDial day={draft} date={date} today={today} settings={settings} canEdit={canEditTime} onTime={setTime} />

      {entry && <div className="pill-row day-delete"><button type="button" className="danger compact" onClick={onDelete}>{t("form.deleteDay")}</button></div>}
    </>
  );
}
