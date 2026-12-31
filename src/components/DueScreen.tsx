import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { updateDay, useItems } from "../db";
import { getSnooze, setSnooze as putSnooze } from "../lib/snooze";
import { reminderDueClosed } from "../native";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm, iso } from "../lib/date";
import { dueItems, type DueItem } from "../lib/due";
import { fmtKg, num } from "../lib/format";
import { isHabit, withMark } from "../lib/habits";
import { previousBp, previousWeight } from "../lib/stats";
import type { BpReading, DayEntry, DaysMap, DayType, Habit, Settings } from "../lib/types";
import { DAY_TYPES } from "../lib/types";
import { AnswersTrail } from "./AnswersTrail";
import { DiaryAdd, DiaryList } from "./Diary";
import { Card, Icon } from "./Card";
import { HabitMarker } from "./HabitMarker";
import { carriedOver, type HabitRow, markFromRow, rowFromMark, stampRow } from "../lib/dayForm";
import { habitAnswered } from "../lib/habits";
import { answered, dayAnswers } from "../lib/layout";
import { ChipScale } from "./ChipScale";
import { ModePicker } from "./ModePicker";
import { ScaleButton } from "./ScaleButton";
import { Stepper } from "./Stepper";
import { WeightPicker } from "./WeightPicker";
import { YesterdaySheet } from "./Yesterday";

const SNOOZE_MIN = 30;
const NO_BP = { sys: "", dia: "", pulse: "" };
/** How long the screen stays after the last answer, to see it and change one's mind. */
const CLOSE_MS = 2500;
const keyOf = (x: DueItem) => (x.kind === "habit" ? "h:" + x.habit.id : x.id);
/** Asked together on one card. */
const CONTEXT = new Set<string>(["energyAm", "energyPm", "dayType", "partner"]);

/**
 * Reminder screen in the spirit of medication apps: once a reminder time has
 * passed and something is still missing, it covers the app and asks for exactly
 * those answers. It has no close button — only "remind me in 30 minutes". What is
 * answered stays in its place and can be changed; a moment after the last answer the
 * screen goes away by itself, unless it is touched again: then it waits for "Done".
 */
export function DueScreen({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(() => new Date());
  const [snooze, setSnooze] = useState(getSnooze);
  useEffect(() => {
    const tick = () => { setNow(new Date()); setSnooze(getSnooze()); };
    const id = setInterval(tick, 60 * 1000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("fitnes:snooze", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); window.removeEventListener("fitnes:snooze", tick); };
  }, []);

  const diaryItems = useItems("diary");
  const diary = diaryItems ? new Set(diaryItems.map((d) => d.date)) : undefined;
  const due = dueItems(settings, days, now, diary);
  const live = due?.items ?? [];
  // On the day form the person is already filling the day in: don't cover it.
  const onForm = useLocation().pathname === "/log";
  const asking = live.length > 0 && now.getTime() >= snooze && !onForm;
  /** Everything asked since the screen opened, answered or not. */
  const [held, setHeld] = useState<{ date: string; items: DueItem[] } | null>(null);
  const [touched, setTouched] = useState(false);
  if (asking) {
    if (held?.date !== due!.date) { setHeld({ date: due!.date, items: live }); setTouched(false); }
    else if (live.some((x) => !held.items.some((y) => keyOf(y) === keyOf(x)))) setHeld({ ...held, items: [...held.items, ...live.filter((x) => !held.items.some((y) => keyOf(y) === keyOf(x)))] });
  } else if (held && (onForm || live.length > 0)) setHeld(null);
  const today = held?.date ?? due?.date ?? iso(now);
  const said = (x: DueItem, d: DayEntry | undefined) => (x.kind === "habit" ? habitAnswered(d, x.habit) : answered(x.id, d, !diary || diary.has(today)));
  // What another set doesn't ask for goes away, unless it has its answer.
  const items = (held?.items ?? live).filter((x) => live.some((y) => keyOf(y) === keyOf(x)) || said(x, days[today]));
  const finished = !!held && !live.length;
  useEffect(() => { if (!finished) setTouched(false); }, [finished]);
  useEffect(() => {
    if (!finished || touched) return;
    const id = setTimeout(() => setHeld(null), CLOSE_MS);
    return () => clearTimeout(id);
  }, [finished, touched]);
  const day: DayEntry = days[today] ?? { date: today, updatedAt: "" };
  const prevW = previousWeight(days, today);
  const [w, setW] = useState("");
  const [scaled, setScaled] = useState(false);
  const lastBp = previousBp(days, today);
  const last = lastBp?.e1 ?? lastBp?.m1;

  const visible = asking || (finished && !onForm);
  // Opened over the lock screen by a reminder: once done (or put off), stop showing over it.
  useEffect(() => { if (!visible) reminderDueClosed(); }, [visible]);
  const navigate = useNavigate();

  // Not asking now: yesterday may still be unfinished (that window has its own rules).
  if (!visible) return <YesterdaySheet days={days} settings={settings} />;
  const save = (patch: Partial<DayEntry>) => updateDay(today, (d) => Object.fromEntries(Object.entries({ ...d, ...patch }).filter(([, v]) => v !== undefined)) as unknown as DayEntry);
  const later = () => {
    const until = Date.now() + SNOOZE_MIN * 60 * 1000;
    putSnooze(until);
    setSnooze(until);
    setHeld(null);
  };

  const answers = dayAnswers(settings, today, days[today], !diary || diary.has(today));

  const ok = (text = "✓") => ({ text, tone: "ok" as const });
  const context = items.filter((x) => CONTEXT.has(keyOf(x)));
  const render = (it: DueItem) => {
    const done = !live.some((x) => keyOf(x) === keyOf(it));
    if (it.kind === "habit") return <DueHabit key={it.habit.id} habit={it.habit} date={today} done={done} />;
    if (it.id === "weight") {
      const value = w || String(prevW?.weight ?? "");
      return (
        <Card key="w" icon="weight" title={t("form.weight")} status={!done ? undefined : ok(day.weight != null ? `${fmtKg(day.weight, lang)} ${t("common.kg")}` : t("form.noWeightChosen"))}>
          <WeightPicker value={value} onChange={(v) => { setW(v); setScaled(false); }} />
          <ScaleButton onWeight={(kg) => { setW(String(kg)); setScaled(true); }} />
          <div className="pill-row">
            <DueWeight value={value} scaled={scaled} onSave={(v) => { setScaled(false); void save({ weight: v, weightCond: "other", noWeight: undefined, weightTime: today === iso(new Date()) ? new Date().toTimeString().slice(0, 5) : undefined }); }} />
            <button type="button" className="pill" onClick={() => { setScaled(false); void save({ noWeight: true, weight: undefined, weightCond: undefined, weightTime: undefined }); }}>{t("form.weightRemove")}</button>
          </div>
        </Card>
      );
    }
    if (it.id === "feel") {
      return (
        <Card key="f" icon="moon" title={t("form.feel")} status={done ? ok() : undefined}>
          <ChipScale value={day.feel == null ? "" : String(day.feel)} onChange={(v) => v && void save({ feel: Number(v) })} values={[1, 2, 3, 4, 5]} label={t("form.feel")} clearable={false} />
          <div className="scale-ends"><span>{t("form.feel.1")}</span><span>{t("form.feel.5")}</span></div>
        </Card>
      );
    }
    if (CONTEXT.has(it.id)) {
      if (it !== context[0]) return null;
      const has = (id: string) => context.some((x) => keyOf(x) === id), all = !live.some((x) => CONTEXT.has(keyOf(x)));
      const scale = (k: "energyAm" | "energyPm") => (
        <div className="field" key={k}><span>{t(k === "energyAm" ? "ctx.energyAm" : "ctx.energyPm")}</span>
          <ChipScale value={day[k] == null ? "" : String(day[k])} onChange={(v) => v && void save({ [k]: Number(v) })} values={[1, 2, 3, 4, 5]} label={t(k === "energyAm" ? "ctx.energyAm" : "ctx.energyPm")} clearable={false} />
        </div>
      );
      return (
        <Card key="ctx" icon="moon" title={t("ctx.title")} status={all ? ok() : undefined}>
          {has("energyAm") && scale("energyAm")}
          {has("energyPm") && scale("energyPm")}
          {has("dayType") && <label className="field"><span>{t("ctx.dayType")}</span>
            <select value={day.dayType ?? ""} onChange={(e) => e.target.value && void save({ dayType: e.target.value as DayType })}>
              <option value="">{t("ctx.dayType.none")}</option>
              {DAY_TYPES.map((k) => <option key={k} value={k}>{t(`ctx.dayType.${k}` as MessageKey)}</option>)}
            </select>
          </label>}
          {has("partner") && <div className="field"><span>{t("ctx.partner")}</span>
            <div className="seg full" role="radiogroup" aria-label={t("ctx.partner")}>
              {([true, false] as const).map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={day.partnerHere === v} className={day.partnerHere === v ? "on" : ""} onClick={() => void save({ partnerHere: v })}>{t(v ? "ctx.yes" : "ctx.no")}</button>
              ))}
            </div>
          </div>}
        </Card>
      );
    }
    if (it.id === "diary") {
      return (
        <Card key="diary" icon="diary" title={t("diary.title")} status={done ? ok() : undefined}>
          <DiaryList entries={(diaryItems ?? []).filter((x) => x.date === today)} showDate={false} />
          <DiaryAdd date={today} compact />
        </Card>
      );
    }
    if (it.id === "note") return <DueNote key="note" date={today} text={day.note ?? ""} done={done} />;
    if (it.id === "bpAm" || it.id === "bpPm") return <DueBp key={it.id} am={it.id === "bpAm"} date={today} day={day} last={last} done={done} />;
    // Strength is a list of exercises: it is filled in on the day's page.
    return <Card key={it.id} icon="strength" title={t("form.strength")} sub={done ? undefined : t("due.onPage")} status={done ? ok() : undefined} />;
  };

  return (
    <div className="due-screen" role="dialog" aria-modal="true" aria-labelledby="due-title">
      <div className="due-sheet" onPointerDown={() => finished && setTouched(true)} onKeyDown={() => finished && setTouched(true)}>
        <AnswersTrail date={today} {...answers} ill={day.ill ?? carriedOver(days, today).ill} type={day.dayType} pair={day.partnerHere} />
        <div className="due-top">
          <span className="card-ic"><Icon name="bell" /></span>
          <div><h2 id="due-title">{t("due.title")}</h2>{today !== iso(now) && <p>{t("due.forDay", { d: ddmm(today) })}</p>}</div>
        </div>
        <ModePicker settings={settings} date={today} day={days[today]} />
        {items.map(render)}
        {finished && <button type="button" className="primary" onClick={() => setHeld(null)}>{t("due.done")}</button>}
        <button type="button" onClick={() => navigate(`/log?date=${today}`)}>{t("due.openDay")}</button>
        {!finished && <button type="button" onClick={later}>{t("due.later")}</button>}
      </div>
    </div>
  );
}

/**
 * The "save" of a card with a button. An answer left without the button is saved when the card goes away ("later", the day's page)
 * or the app does, so nothing that was typed is lost. `by` is off for wheels and sliders, which move under a finger that only scrolls.
 */
function useKept(answer: string | null, save: () => void, by = true, saved: string | null = null): () => void {
  const now = useRef({ answer, save, by }), kept = useRef(saved);
  useEffect(() => { now.current = { answer, save, by }; });
  const keep = () => { const x = now.current; if (x.answer == null) return; kept.current = x.answer; x.save(); };
  useEffect(() => {
    const leave = () => { if (now.current.by && now.current.answer !== kept.current) keep(); }, hide = () => { if (document.visibilityState === "hidden") leave(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); leave(); };
  }, []);
  return keep;
}

/** Weight from the wheel or the scale; what the scale measured is an answer by itself. */
function DueWeight({ value, scaled, onSave }: { value: string; scaled: boolean; onSave: (kg: number) => void }) {
  const { t, lang } = useI18n();
  const kg = num(value), save = useKept(kg ? String(kg) : null, () => onSave(kg!), scaled);
  return <button type="button" className="primary compact" disabled={!kg} onClick={save}>{t("due.save")} {kg ? fmtKg(kg, lang) : ""}</button>;
}

/** Morning or evening pressure. */
function DueBp({ am, date, day, last, done }: { am: boolean; date: string; day: DayEntry; last: BpReading | undefined; done: boolean }) {
  const { t } = useI18n();
  const [bp, setBp] = useState(NO_BP);
  const title = t(am ? "lay.f.bpAm" : "lay.f.bpPm"), was = am ? day.bp?.m2 ?? day.bp?.m1 : day.bp?.e2 ?? day.bp?.e1;
  const reading = { sys: num(bp.sys), dia: num(bp.dia), pulse: num(bp.pulse) }, full = !!reading.sys && !!reading.dia;
  const slot = am ? (day.bp?.m1 ? "m2" : "m1") : day.bp?.e1 ? "e2" : "e1";
  const save = useKept(full ? JSON.stringify(reading) : null, () => void updateDay(date, (d) => ({ ...d, bp: { ...d.bp, [slot]: reading } })));
  // Another "save" here would add a second reading, so a saved one is corrected on the day's page.
  if (done) return <Card icon="heart" title={title} sub={t("due.bpFix")} status={{ text: `${was?.sys ?? "—"}/${was?.dia ?? "—"}`, tone: "ok" }} />;
  return (
    <Card icon="heart" title={title}>
      <div className="ex-steps">
        <div><span>{t("form.bpSys")}</span><Stepper value={bp.sys} onChange={(v) => setBp((p) => ({ ...p, sys: v }))} step={1} min={60} max={260} start={last?.sys ?? 120} label={t("form.bpSys")} /></div>
        <div><span>{t("form.bpDia")}</span><Stepper value={bp.dia} onChange={(v) => setBp((p) => ({ ...p, dia: v }))} step={1} min={30} max={180} start={last?.dia ?? 80} label={t("form.bpDia")} /></div>
        <div><span>{t("form.bpPulse")}</span><Stepper value={bp.pulse} onChange={(v) => setBp((p) => ({ ...p, pulse: v }))} step={1} min={30} max={220} start={last?.pulse ?? 70} label={t("form.bpPulse")} /></div>
      </div>
      <div className="pill-row"><button type="button" className="primary compact" disabled={!full} onClick={save}>{t("due.save")}</button></div>
    </Card>
  );
}

/** A line about the day. */
function DueNote({ date, text, done }: { date: string; text: string; done: boolean }) {
  const { t } = useI18n();
  const [v, setV] = useState(text);
  const save = useKept(v.trim() || null, () => void updateDay(date, (d) => ({ ...d, note: v.trim() })), true, text);
  return (
    <Card icon="diary" title={t("form.note")} status={done ? { text: "✓", tone: "ok" } : undefined}>
      <textarea className="short" maxLength={1000} aria-label={t("form.note")} placeholder={t("form.notePh")} value={v} onChange={(e) => setV(e.target.value)} />
      <div className="pill-row"><button type="button" className="primary compact" disabled={!v.trim()} onClick={save}>{t("due.save")}</button></div>
    </Card>
  );
}

/** One habit or own field on the reminder screen: statuses save on tap, measured answers on "Save". */
function DueHabit({ habit, date, done }: { habit: Habit; date: string; done: boolean }) {
  const { t } = useI18n();
  const [row, setRow] = useState<HabitRow>(() => rowFromMark(undefined));
  const measured = (habit.measure?.type ?? "status") !== "status";
  const save = (r: HabitRow) => { const now = stampRow(undefined, r, date); setRow(now); void updateDay(date, (d) => withMark(d, habit.id, markFromRow(habit, now))); };
  const given = measured && row.value !== "" && markFromRow(habit, row) != null, wheel = habit.measure?.type === "slider" || habit.measure?.type === "drum";
  const keep = useKept(given ? row.value : null, () => save(row), !wheel);
  return (
    <Card icon={isHabit(habit) ? "habits" : "own"} title={habit.title} status={done ? { text: "✓", tone: "ok" } : undefined}>
      <HabitMarker habit={habit} untitled skip row={row} onChange={(r) => { if (!measured || r.status === "rest" || (r.status === "" && r.value === "")) save(r); else setRow(r); }} />
      {measured && <div className="pill-row"><button type="button" className="primary compact" disabled={!given} onClick={keep}>{t("due.save")}</button></div>}
    </Card>
  );
}
