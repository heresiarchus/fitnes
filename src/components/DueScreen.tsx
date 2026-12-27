import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { updateDay, useItems } from "../db";
import { getSnooze, setSnooze as putSnooze } from "../lib/snooze";
import { reminderDueClosed } from "../native";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm, iso } from "../lib/date";
import { dueItems, type DueItem } from "../lib/due";
import { fmtKg, num } from "../lib/format";
import { activeHabits, withMark } from "../lib/habits";
import { previousBp, previousWeight } from "../lib/stats";
import type { DayEntry, DaysMap, DayType, Habit, Settings } from "../lib/types";
import { DAY_TYPES } from "../lib/types";
import { AnswersTrail } from "./AnswersTrail";
import { DiaryAdd } from "./Diary";
import { Card, Icon } from "./Card";
import { HabitMarker } from "./HabitMarker";
import { dayAnswers, type HabitRow, markFromRow, rowFromMark, toFormState } from "../lib/dayForm";
import { ChipScale } from "./ChipScale";
import { ScaleButton } from "./ScaleButton";
import { Stepper } from "./Stepper";
import { WeightPicker } from "./WeightPicker";
import { YesterdaySheet } from "./Yesterday";

const SNOOZE_MIN = 30;

/**
 * Reminder screen in the spirit of medication apps: once a reminder time has
 * passed and something is still missing, it covers the app and asks for exactly
 * those answers. It has no close button — only "remind me in 30 minutes" — and
 * disappears by itself when everything is answered.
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
  const today = due?.date ?? iso(now);
  const items = due?.items ?? [];
  const day: DayEntry = days[today] ?? { date: today, updatedAt: "" };
  const prevW = previousWeight(days, today);
  const [w, setW] = useState("");
  const [bp, setBp] = useState({ sys: "", dia: "", pulse: "" });
  const lastBp = previousBp(days, today);
  const last = lastBp?.e1 ?? lastBp?.m1;

  const visible = items.length > 0 && now.getTime() >= snooze;
  // Opened over the lock screen by a reminder: once done (or put off), stop showing over it.
  useEffect(() => { if (!visible) reminderDueClosed(); }, [visible]);
  // On the day form the person is already filling the day in: don't cover it.
  const onForm = useLocation().pathname === "/log";
  const navigate = useNavigate();

  // Not asking now: yesterday may still be unfinished (that window has its own rules).
  if (!visible || onForm) return <YesterdaySheet days={days} settings={settings} />;
  const save = (patch: Partial<DayEntry>) => updateDay(today, (d) => ({ ...d, ...patch }));
  const later = () => {
    const until = Date.now() + SNOOZE_MIN * 60 * 1000;
    putSnooze(until);
    setSnooze(until);
  };

  const habits = activeHabits(settings.habits, today);
  const answers = dayAnswers(toFormState(days[today], "light", null, habits), habits, false, !diary || diary.has(today));

  const render = (it: DueItem) => {
    if (it.kind === "weight") {
      const value = w || String(prevW?.weight ?? "");
      return (
        <Card key="w" icon="weight" title={t("form.weight")}>
          <WeightPicker value={value} onChange={setW} />
          <ScaleButton onWeight={(kg) => setW(String(kg))} />
          <div className="pill-row">
            <button type="button" className="primary compact" onClick={() => { const v = num(value); if (v) void save({ weight: v, weightCond: "other" }); }}>
              {t("due.save")} {value ? fmtKg(num(value), lang) : ""}
            </button>
            <button type="button" className="pill" onClick={() => void save({ noWeight: true })}>{t("form.weightRemove")}</button>
          </div>
        </Card>
      );
    }
    if (it.kind === "feel") {
      return (
        <Card key="f" icon="moon" title={t("form.feel")}>
          <ChipScale value="" onChange={(v) => v && void save({ feel: Number(v) })} values={[1, 2, 3, 4, 5]} label={t("form.feel")} clearable={false} />
          <div className="scale-ends"><span>{t("form.feel.1")}</span><span>{t("form.feel.5")}</span></div>
        </Card>
      );
    }
    if (it.kind === "context") {
      const scale = (k: "energyAm" | "energyPm") => (
        <div className="field"><span>{t(k === "energyAm" ? "ctx.energyAm" : "ctx.energyPm")}</span>
          <ChipScale value={day[k] == null ? "" : String(day[k])} onChange={(v) => v && void save({ [k]: Number(v) })} values={[1, 2, 3, 4, 5]} label={t(k === "energyAm" ? "ctx.energyAm" : "ctx.energyPm")} clearable={false} />
        </div>
      );
      return (
        <Card key="ctx" icon="moon" title={t("ctx.title")}>
          {scale("energyAm")}
          {scale("energyPm")}
          <label className="field"><span>{t("ctx.dayType")}</span>
            <select value={day.dayType ?? ""} onChange={(e) => e.target.value && void save({ dayType: e.target.value as DayType })}>
              <option value="">{t("ctx.dayType.none")}</option>
              {DAY_TYPES.map((k) => <option key={k} value={k}>{t(`ctx.dayType.${k}` as MessageKey)}</option>)}
            </select>
          </label>
          <div className="field"><span>{t("ctx.partner")}</span>
            <div className="seg full" role="radiogroup" aria-label={t("ctx.partner")}>
              {([true, false] as const).map((v) => (
                <button key={String(v)} type="button" role="radio" aria-checked={day.partnerHere === v} className={day.partnerHere === v ? "on" : ""} onClick={() => void save({ partnerHere: v })}>{t(v ? "ctx.yes" : "ctx.no")}</button>
              ))}
            </div>
          </div>
        </Card>
      );
    }
    if (it.kind === "diary") {
      return (
        <Card key="diary" icon="diary" title={t("diary.title")}>
          <DiaryAdd date={today} compact />
        </Card>
      );
    }
    if (it.kind === "bp") {
      const ok = num(bp.sys) && num(bp.dia);
      return (
        <Card key="bp" icon="heart" title={t("cal.bpAdd")}>
          <div className="ex-steps">
            <div><span>{t("form.bpSys")}</span><Stepper value={bp.sys} onChange={(v) => setBp((p) => ({ ...p, sys: v }))} step={1} min={60} max={260} start={last?.sys ?? 120} label={t("form.bpSys")} /></div>
            <div><span>{t("form.bpDia")}</span><Stepper value={bp.dia} onChange={(v) => setBp((p) => ({ ...p, dia: v }))} step={1} min={30} max={180} start={last?.dia ?? 80} label={t("form.bpDia")} /></div>
            <div><span>{t("form.bpPulse")}</span><Stepper value={bp.pulse} onChange={(v) => setBp((p) => ({ ...p, pulse: v }))} step={1} min={30} max={220} start={last?.pulse ?? 70} label={t("form.bpPulse")} /></div>
          </div>
          <div className="pill-row"><button type="button" className="primary compact" disabled={!ok} onClick={() => void save({ bp: { ...(day.bp ?? {}), [day.bp?.e1 ? "e2" : "e1"]: { sys: num(bp.sys), dia: num(bp.dia), pulse: num(bp.pulse) } } })}>{t("due.save")}</button></div>
        </Card>
      );
    }
    return <DueHabit key={it.habit.id} habit={it.habit} date={today} />;
  };

  return (
    <div className="due-screen" role="dialog" aria-modal="true" aria-labelledby="due-title">
      <div className="due-sheet">
        <AnswersTrail date={today} {...answers} />
        <div className="due-top">
          <span className="card-ic"><Icon name="bell" /></span>
          <div><h2 id="due-title">{t("due.title")}</h2>{today !== iso(now) && <p>{t("due.forDay", { d: ddmm(today) })}</p>}</div>
        </div>
        {items.map(render)}
        <button type="button" onClick={() => navigate(`/log?date=${today}`)}>{t("due.openDay")}</button>
        <button type="button" onClick={later}>{t("due.later")}</button>
      </div>
    </div>
  );
}

/** One habit on the reminder screen: statuses save on tap, measured answers on "Save". */
function DueHabit({ habit, date }: { habit: Habit; date: string }) {
  const { t } = useI18n();
  const [row, setRow] = useState<HabitRow>(() => rowFromMark(undefined));
  const measured = (habit.measure?.type ?? "status") !== "status";
  const save = (r: HabitRow) => { const mk = markFromRow(habit, r); if (mk) void updateDay(date, (d) => withMark(d, habit.id, mk)); };
  return (
    <Card icon="habits" title={habit.title}>
      <HabitMarker habit={{ ...habit, title: "" }} row={row} onChange={(r) => { setRow(r); if (!measured || r.status === "rest") save(r); }} />
      {measured && <div className="pill-row"><button type="button" className="primary compact" disabled={row.value === ""} onClick={() => save(row)}>{t("due.save")}</button></div>}
    </Card>
  );
}
