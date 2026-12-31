import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DayFacts } from "../components/DayFacts";
import { Head } from "../components/Head";
import { PeriodNav } from "../components/PeriodNav";
import { Stepper } from "../components/Stepper";
import { YearGrid } from "../components/YearGrid";
import { useToday } from "../clock";
import { updateDay } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { addDays, ddmm, iso, monthDates, parseIso } from "../lib/date";
import { fmt, monthName, num } from "../lib/format";
import { type BpAvg, bpIsHigh, bpPeriod, bpSummary, morningWeight, nextBpSlot, previousBp } from "../lib/stats";
import type { DaysMap, Settings } from "../lib/types";
import { History } from "./History";

type Mode = "activity" | "bp" | "weight";
const MODES: Mode[] = ["activity", "bp", "weight"];
type View = "calendar" | "list" | "year";
const VIEWS: View[] = ["calendar", "list", "year"];

export function CalendarPage({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const today = useToday();
  const [params] = useSearchParams();
  const [view, setView] = useState<View>(VIEWS.find((v) => v === params.get("view")) ?? "calendar");
  const [mode, setMode] = useState<Mode>("activity");
  // Opened from a chart: ?month=YYYY-MM shows that month.
  const startOffset = (() => {
    const m = /^(\d{4})-(\d{2})$/.exec(params.get("month") ?? "");
    if (!m) return 0;
    const now = new Date();
    return (Number(m[1]) - now.getFullYear()) * 12 + (Number(m[2]) - 1 - now.getMonth());
  })();
  const [offset, setOffset] = useState(startOffset);
  const [selected, setSelected] = useState(() => (startOffset ? monthDates(startOffset)[0] : today));
  const dates = monthDates(offset);
  const lead = (parseIso(dates[0]).getDay() + 6) % 7;
  const mark = settings.bpMark;
  const bpMonth = bpPeriod(days, dates);
  const bpText = (a: BpAvg | null) => (a ? `${a.sys}/${a.dia}` : "—");

  function changeMonth(o: number) {
    setOffset(o);
    const m = monthDates(o);
    setSelected(m.includes(today) ? today : m[0]);
  }

  function cell(date: string) {
    const d = days[date];
    if (!d) return null;
    if (mode === "weight") {
      const w = morningWeight(d);
      return w == null ? null : <span className="cv">{fmt(w, lang)}</span>;
    }
    if (mode === "bp") {
      const s = bpSummary(d);
      if (!s.morning && !s.evening) return null;
      return (
        <>
          <span className={"cv" + (bpIsHigh(s.morning, mark) ? " high" : "")}>{s.morning ? `${s.morning.sys}/${s.morning.dia}` : "·"}</span>
          <span className={"cv" + (bpIsHigh(s.evening, mark) ? " high" : "")}>{s.evening ? `${s.evening.sys}/${s.evening.dia}` : "·"}</span>
        </>
      );
    }
    const moved = !!d.walkMin || !!d.cardioMin;
    return (
      <>
        {d.steps != null && <span className={"cv" + (settings.stepGoal != null && d.steps >= settings.stepGoal ? " good" : "")}>{fmt(d.steps / 1000, lang)}</span>}
        <span className="marks">
          {moved && <i className="m-walk" />}
          {!!d.strength?.length && <i className="m-str" />}
          {!!d.flags?.length && <b className="m-flag">!</b>}
        </span>
      </>
    );
  }

  return (
    <>
      <header className="page-head">
        <h1>{t("cal.title")}</h1>
        <div className="seg full" role="tablist">
          {VIEWS.map((v) => (
            <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => setView(v)}>{t(`cal.view.${v}` as MessageKey)}</button>
          ))}
        </div>
      </header>

      {view === "list" ? <History days={days} /> : view === "year" ? <YearGrid days={days} /> : (
        <>
          <section className="block">
            <PeriodNav label={monthName(dates[0], lang)} offset={offset} onChange={changeMonth}
              prevLabel={t("common.prev")} nextLabel={t("common.next")} nowLabel={t("common.current")} />
            <div className="seg full" role="tablist">
              {MODES.map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{t(`cal.mode.${m}` as MessageKey)}</button>
              ))}
            </div>
            <div className={"cal mode-" + mode}>
              {t("cal.wd").split(",").map((w) => <span key={w} className="cal-wd">{w}</span>)}
              {Array.from({ length: lead }, (_, i) => <span key={"b" + i} />)}
              {dates.map((date) => (
                <button key={date} type="button" disabled={date > today}
                  className={"cal-day" + (date === selected ? " sel" : "") + (date === today ? " today" : "") + (days[date] ? " has" : "")}
                  aria-pressed={date === selected} aria-label={ddmm(date)} onClick={() => setSelected(date)}>
                  <span className="cd">{Number(date.slice(8))}</span>
                  {cell(date)}
                </button>
              ))}
            </div>
            <Head as="label" title={<span className="status">{t(`cal.mode.${mode}` as MessageKey)}</span>} help={t(`cal.legend.${mode}` as MessageKey, mark)} />
            {mode === "bp" && (
              <p className="status" style={{ margin: 0 }}>
                <b>{t("cal.bpMonth")}:</b> {t("cal.morning")} <span className={"num" + (bpIsHigh(bpMonth.morning, mark) ? " high" : "")}>{bpText(bpMonth.morning)}</span>
                {" · "}{t("cal.evening")} <span className={"num" + (bpIsHigh(bpMonth.evening, mark) ? " high" : "")}>{bpText(bpMonth.evening)}</span>
                {" · "}{t("cal.bpDays", { n: bpMonth.daysWith })}
              </p>
            )}
          </section>

          {mode === "bp" && <BpQuickAdd key={selected} date={selected} today={today} days={days} />}
          <DayFacts date={selected} day={days[selected]} settings={settings} />
        </>
      )}
    </>
  );
}

function BpQuickAdd({ date, today, days }: { date: string; today: string; days: DaysMap }) {
  const { t } = useI18n();
  const prev = previousBp(days, iso(addDays(parseIso(date), 1)));
  const last = prev?.e1 ?? prev?.m1 ?? prev?.m2 ?? prev?.e2;
  const [part, setPart] = useState<"am" | "pm" | "ep">(date === today && new Date().getHours() >= 14 ? "pm" : "am");
  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [pulse, setPulse] = useState("");
  const [msg, setMsg] = useState<{ text: string; kind?: "ok" | "err" }>({ text: "" });
  const slot = part === "ep" ? "ep" : nextBpSlot(days[date], part === "am" ? 8 : 20);

  async function add() {
    const s = num(sys), d = num(dia);
    if (s == null || d == null) { setMsg({ text: t("cal.bpNeed"), kind: "err" }); return; }
    if (!slot) return;
    const reading = { sys: s, dia: d, pulse: num(pulse) };
    // Readings during a night episode stay out of the morning/evening averages.
    if (slot === "ep") await updateDay(date, (cur) => ({ ...cur, bpEpisodes: [...(cur.bpEpisodes ?? []), { time: new Date().toTimeString().slice(0, 5), ...reading }], nightEpisode: true }));
    else await updateDay(date, (cur) => ({ ...cur, bp: { ...(cur.bp ?? {}), [slot]: reading } }));
    setMsg({ text: t("cal.bpSaved", { v: `${s}/${d}` }), kind: "ok" });
    setSys(""); setDia(""); setPulse("");
  }

  return (
    <section className="block">
      <Head title={t("cal.bpAddFor", { d: ddmm(date) })} />
      <div>
        <div className="seg full" role="radiogroup">
          {(["am", "pm", "ep"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={part === p} className={part === p ? "on" : ""} onClick={() => setPart(p)}>{t(p === "am" ? "cal.morning" : p === "pm" ? "cal.evening" : "cal.bpEpisode")}</button>
          ))}
        </div>
      </div>
      {slot ? (
        <>
          <div className="ex-steps">
            <div><span>{t("form.bpSys")}</span><Stepper value={sys} onChange={setSys} step={1} min={60} max={260} start={last?.sys ?? 120} label={t("form.bpSys")} /></div>
            <div><span>{t("form.bpDia")}</span><Stepper value={dia} onChange={setDia} step={1} min={30} max={180} start={last?.dia ?? 80} label={t("form.bpDia")} /></div>
            <div><span>{t("form.bpPulse")}</span><Stepper value={pulse} onChange={setPulse} step={1} min={30} max={220} start={last?.pulse ?? 70} label={t("form.bpPulse")} /></div>
          </div>
          <div className="actions"><button type="button" className="primary" onClick={add}>{t("cal.bpAdd")}</button></div>
          {msg.text && <span className={"status " + (msg.kind ?? "")} role="status">{msg.text}</span>}
        </>
      ) : (
        <p className="status" style={{ margin: 0 }}>{msg.kind === "ok" ? msg.text + " " : ""}{t("cal.bpSlotsFull")}</p>
      )}
    </section>
  );
}
