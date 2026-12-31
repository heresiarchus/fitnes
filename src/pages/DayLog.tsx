import { Fragment, type ReactNode, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useHour, useOpenedDay, useToday } from "../clock";
import { AccountWarning } from "../components/AccountWarning";
import { AnswersTrail } from "../components/AnswersTrail";
import { blockArt } from "../components/Art";
import { ask } from "../components/Ask";
import { Card } from "../components/Card";
import { DayDial, type TimeOf } from "../components/DayDial";
import { HabitMarker } from "../components/HabitMarker";
import { ModePicker } from "../components/ModePicker";
import { SamsungLine } from "../components/SamsungLine";
import { YesterdayCard } from "../components/Yesterday";
import { deleteDay, useItems } from "../db";
import { useI18n } from "../i18n";
import { andList } from "../i18n/plural";
import { ddmm } from "../lib/date";
import { carriedOver, type DayFormState, fromFormState, markFromRow, rowFromMark, stampRow, toFormState } from "../lib/dayForm";
import { dueName } from "../lib/due";
import { activeHabits, habitAnswered, markOf } from "../lib/habits";
import { type Block, type BlockId, blocksOf, dayAsks, habitField, required, shown, written } from "../lib/layout";
import { forDay } from "../lib/modes";
import { previousWeight } from "../lib/stats";
import { BP_SLOTS, type BuiltInField, type DayEntry, type DaysMap, type FieldId, fromWatch, type Habit, type Settings, SOURCE_KEYS, type SourceKey } from "../lib/types";
import { skyBehindBars, useScene } from "../look";
import { BpBlock } from "./log/BpBlock";
import { cardioKindOf, okChip, todoChip } from "./log/common";
import { DayNav } from "./log/DayNav";
import { EveningBlock } from "./log/EveningBlock";
import { IllBlock } from "./log/IllBlock";
import { MoveBlock } from "./log/MoveBlock";
import { PainBlock } from "./log/PainBlock";
import { StrengthBlock } from "./log/StrengthBlock";
import { useAutosave } from "./log/useAutosave";
import { WeightBlock } from "./log/WeightBlock";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function DayLog({ days, settings }: { days: DaysMap; settings: Settings }) {
  const [params, setParams] = useSearchParams();
  const { lang } = useI18n();
  const today = useToday();
  const { day: opened, follow } = useOpenedDay();
  const scene = useScene();
  // The day's path begins under the phone's own clock and battery.
  useEffect(() => skyBehindBars(scene), [scene, settings.theme]);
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
  // while live DB updates for the same date don't wipe unsaved edits. By language too: the kind of
  // cardio is told by its name, and the names may come a moment after the page.
  return (
    <DayForm key={`${date} ${lang}`} date={date} today={today} entry={days[date]} days={days} settings={settings}
      rolled={rolled === date && date !== today} goTo={params.get("at")}
      onDate={(d) => { setRolled(null); if (d === today) follow(); setParams(d === today ? {} : { date: d }, { replace: true }); }} />
  );
}

interface DayFormProps {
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

/** The form of one day: what is asked and in which order is here, each block of questions is a file in ./log. */
function DayForm({ date, today, entry, days, settings: usual, rolled, goTo, onDate }: DayFormProps) {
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
  const [cardioKind, setCardioKind] = useState(() => cardioKindOf(entry?.cardioWhat ?? "", t, entry?.cardioMin != null));
  const watch: SourceKey[] = SOURCE_KEYS.filter((k) => fromWatch(settings, k));
  const isWatch = (k: SourceKey) => watch.includes(k);
  const bpOpen = !!entry?.bp;
  const set = <K extends keyof DayFormState>(k: K, v: DayFormState[K]) => setF((p) => ({ ...p, [k]: v }));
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

  const { savedAt, saveErr } = useAutosave({
    date, entry, f, setF, prevWeight: prevW?.weight ?? null, habits, opt, diary,
    onTaken: (form, drawn) => { if (form.cardioWhat !== drawn.cardioWhat || form.cardio !== drawn.cardio) setCardioKind(cardioKindOf(form.cardioWhat, t, form.cardio !== "")); },
  });
  const [openEx, setOpenEx] = useState<string | null>(null);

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

  const todayDiary = (diary ?? []).filter((x) => x.date === date);
  const ownIn = (b: Block | undefined) => (b?.fields ?? []).map((id) => own.get(id)).filter((h) => h != null);
  const habitList = ownIn(blocks.find((b) => b.id === "habits")), habitsDone = habitList.filter((h) => habitAnswered(draft, h)).length;
  const answers = { done: asked.length - missing.length, total: asked.length }, closed = asked.length > 0 && !missing.length;
  const saved = saveErr || (savedAt && t("day.saved", { t: savedAt }));

  /** One of the person's own questions, wherever on the page it is. */
  const ownField = (h: Habit) => (
    <div key={h.id} id={`day-${habitField(h)}`} className="own-field">
      <HabitMarker habit={h} row={f.habits[h.id] ?? rowFromMark(undefined)} skip={asked.includes(habitField(h))}
        onChange={(row) => setF((p) => ({ ...p, habits: { ...p.habits, [h.id]: stampRow(p.habits[h.id], row, date) } }))} />
    </div>
  );

  const manualSteps = !isWatch("steps") && vis("steps"), manualMoves = !isWatch("exercise") && vis("workouts");
  const bpAsked = asked.includes("bpAm") || (evening && asked.includes("bpPm"));
  const bpSlots = BP_SLOTS.filter((sl) => vis(sl[0] === "m" ? "bpAm" : "bpPm"));
  const form = { f, setF, set }, isToday = date === today;
  const block: Record<BlockId, ReactNode> = {
    weight: !isWatch("weight") && vis("weight") && <WeightBlock {...form} isToday={isToday} prev={prevW?.weight ?? null} needed={required(settings, "weight", date, draft)} />,
    habits: habitList.length > 0 && (
      <Card icon="habits" title={t("habit.title")} status={habitsDone === habitList.length ? okChip("✓") : todoChip(`${habitsDone}/${habitList.length}`)}>
        {habitList.map(ownField)}
      </Card>
    ),
    watch: (manualSteps || manualMoves) && <MoveBlock {...form} steps={manualSteps} moves={manualMoves} cardioKind={cardioKind} setCardioKind={setCardioKind} />,
    strength: vis("strength") && <StrengthBlock {...form} date={date} days={days} asked={asked.includes("strength")} missing={missing.includes("strength")} open={openEx} setOpen={setOpenEx} />,
    bp: !isWatch("bp") && bpSlots.length > 0 && <BpBlock f={f} setF={setF} date={date} days={days} slots={bpSlots} open={bpOpen || bpAsked} missing={missing.includes("bpAm") || missing.includes("bpPm")} />,
    evening: eveningIds.some(vis) && (
      <EveningBlock {...form} date={date} fields={eveningIds.filter(vis)} own={(id) => (own.has(id) ? ownField(own.get(id)!) : null)} diary={todayDiary}
        open={evening || goTo === "evening" || eveningIds.includes(goTo as FieldId)} status={eveningAsked && !eveningLeft ? okChip("✓") : evening && eveningLeft ? todoChip(t("form.required")) : undefined} />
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
        <DayNav date={date} today={today} onDate={onDate} />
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
          <Card key={b.id} icon={blockArt(b.art)} title={b.title} status={b.fields.some((id) => missing.includes(id)) ? (evening ? todoChip(t("form.required")) : undefined) : list.every((h) => habitAnswered(draft, h)) ? okChip("✓") : undefined}>
            {list.map(ownField)}
          </Card>
        );
      })}

      {f.ill && <IllBlock {...form} isToday={isToday} />}
      {f.painOn && <PainBlock {...form} />}

      <DayDial day={draft} date={date} today={today} settings={settings} canEdit={canEditTime} onTime={setTime} />

      {entry && <div className="pill-row day-delete"><button type="button" className="danger compact" onClick={onDelete}>{t("form.deleteDay")}</button></div>}
    </>
  );
}
