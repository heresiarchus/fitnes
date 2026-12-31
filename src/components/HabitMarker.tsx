import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { unitFor } from "../i18n/plural";
import { type HabitRow, markFromRow } from "../lib/dayForm";
import { fmt, hmin } from "../lib/format";
import { isPlain, joinSpan, optionsOf, spanEnds } from "../lib/habits";
import { spanMinutes } from "../lib/own";
import type { Habit } from "../lib/types";
import { HABIT_STATUSES } from "../lib/types";
import { ChipScale } from "./ChipScale";
import { Head } from "./Head";
import { Stepper } from "./Stepper";
import { Wheel } from "./Wheel";

interface Props {
  habit: Habit;
  row: HabitRow;
  onChange: (row: HabitRow) => void;
  /** Shown instead of the buttons' feedback, e.g. "taken from logged movement". */
  note?: string;
  /** Home screen: just the answer buttons; details (fields, reason, feedback) are filled on the day page. */
  compact?: boolean;
  /** A plain question that is asked for can also be left without an answer; a habit always has its "rest". */
  skip?: boolean;
  /** Its name already stands above, as the title of the card. */
  untitled?: boolean;
}

/** One habit or own field, answered with the control chosen in the builder. No streaks, no counters. */
export function HabitMarker({ habit, row, onChange: save, note, compact = false, skip = false, untitled = false }: Props) {
  const { t, lang } = useI18n();
  // The tick draws itself only for the tap that earned it, not every time the screen opens.
  const [drawn, setDrawn] = useState(false);
  const counts = (r: HabitRow) => { const s = markFromRow(habit, r)?.status; return s === "done" || s === "min"; };
  const ticked = counts(row);
  const onChange = (r: HabitRow) => { const now = counts(r); if (now !== ticked) setDrawn(now); save(r); };
  const m = habit.measure;
  const type = m?.type ?? "status";
  const did = row.status === "done" || row.status === "min", plain = isPlain(habit);
  // The status follows the answer: without one it is gone too, or the day would still count it as given.
  const setValue = (v: string) => onChange({ ...row, value: v, status: "" });
  // "1 чашка", "5 чашок": the word goes with the number shown, and the target has a word of its own.
  const word = m?.unit ? unitFor(row.value === "" ? m.min ?? 0 : Number(row.value), m.unit) : "", unit = word && ` ${word}`;
  const min = m?.min ?? 0, max = m?.max ?? 10, step = m?.step || 1;

  let control;
  if (type === "status") {
    control = (
      <div className="seg full" role="radiogroup" aria-label={habit.title}>
        {HABIT_STATUSES.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={row.status === s} className={row.status === s ? "on" : ""}
            onClick={() => onChange({ ...row, status: row.status === s ? "" : s })}>{t(`habit.status.${s}`)}</button>
        ))}
      </div>
    );
  } else if (type === "yesno") {
    control = (
      <div className="seg full" role="radiogroup" aria-label={habit.title}>
        {(["yes", "no"] as const).map((v) => (
          <button key={v} type="button" role="radio" aria-checked={row.value === v} className={row.value === v ? "on" : ""}
            onClick={() => setValue(row.value === v ? "" : v)}>{t(v === "yes" ? "ctx.yes" : "ctx.no")}</button>
        ))}
      </div>
    );
  } else if (type === "count") {
    control = <div className="measure-row"><Stepper value={row.value} onChange={setValue} step={step} min={min} max={max} decimals={step < 1 ? 1 : 0} label={habit.title} />{unit && <span className="unit">{word}</span>}</div>;
  } else if (type === "slider") {
    const v = row.value === "" ? min : Number(row.value);
    control = (
      <div className="rate">
        <input type="range" min={min} max={max} step={step} value={v} aria-label={habit.title}
          style={{ ["--p" as string]: `${((v - min) / Math.max(1, max - min)) * 100}%` }} onChange={(e) => setValue(e.target.value)} />
        <output>{row.value === "" ? "—" : fmt(v, lang, step < 1 ? 1 : 0)}<small>{unit}</small></output>
      </div>
    );
  } else if (type === "drum") {
    const items: string[] = [];
    for (let x = min; x <= max + 1e-9 && items.length < 500; x += step) items.push(fmt(x, lang, step < 1 ? 1 : 0));
    const idx = row.value === "" ? 0 : Math.round((Number(row.value) - min) / step);
    control = (
      <div className={"measure-drum" + (row.value === "" ? " pending" : "")}>
        <Wheel items={items} index={Math.max(0, Math.min(items.length - 1, idx))} onChange={(i) => setValue(String(Math.round((min + i * step) * 100) / 100))} label={habit.title} />
        {unit && <span className="unit">{word}</span>}
      </div>
    );
  } else if (type === "scale") {
    const n = Math.max(2, Math.min(10, m?.max ?? 5));
    control = <ChipScale value={row.value} onChange={setValue} values={Array.from({ length: n }, (_, i) => i + 1)} label={habit.title} />;
  } else if (type === "text") {
    control = <Words value={row.value} onChange={setValue} label={habit.title} />;
  } else if (type === "time") {
    control = (
      <div className="time-row">
        <input type="time" aria-label={habit.title} value={row.value} onChange={(e) => setValue(e.target.value)} />
        <button type="button" className="pill" onClick={() => setValue(new Date().toTimeString().slice(0, 5))}>{t("own.now")}</button>
      </div>
    );
  } else if (type === "span") {
    // Skipping the question empties both ends.
    control = <Span key={row.status === "rest" ? "skipped" : "given"} value={row.value} onChange={setValue} label={habit.title} />;
  } else if (type === "multi") {
    const on = optionsOf(row.value), all = [...(m?.options ?? []), ...on.filter((o) => !m?.options?.includes(o))];
    control = (
      <div className="choice-row" role="group" aria-label={habit.title}>
        {all.map((o) => (
          <button key={o} type="button" aria-pressed={on.includes(o)} className={"chip" + (on.includes(o) ? " on" : "")} onClick={() => setValue(all.filter((x) => (x === o ? !on.includes(o) : on.includes(x))).join(", "))}>{o}</button>
        ))}
      </div>
    );
  } else {
    control = (
      <div className="choice-row" role="radiogroup" aria-label={habit.title}>
        {(m?.options ?? []).map((o) => (
          <button key={o} type="button" role="radio" aria-checked={row.value === o} className={"chip" + (row.value === o ? " on" : "")} onClick={() => setValue(row.value === o ? "" : o)}>{o}</button>
        ))}
      </div>
    );
  }

  return (
    <div className={"habit" + (row.status ? " marked s-" + row.status : "")}>
      <Head as="label" title={<b className="habit-title">{!untitled && habit.title}{!untitled && !plain && <svg className={"tick" + (ticked ? " on" : "") + (drawn ? " draw" : "")} viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4 12.5l5.500 5.500L20 7" /></svg>}</b>} help={habit.minVersion && !plain ? t("habit.min", { min: habit.minVersion }) : undefined} />
      {control}
      {type !== "status" && (!plain || skip || row.status === "rest" || !!m?.target) && (
        <div className="pill-row">
          {(!plain || skip || row.status === "rest") && <button type="button" className={"pill" + (row.status === "rest" ? " on" : "")} aria-pressed={row.status === "rest"} onClick={() => onChange({ ...row, value: "", status: row.status === "rest" ? "" : "rest" })}>{t(plain ? "own.skip" : "habit.status.rest")}</button>}
          {m?.target ? <span className="status">{t(m.atMost ? "own.limit" : "habit.target", { n: fmt(m.target, lang, m.target % 1 ? 1 : 0), unit: m.unit ? ` ${unitFor(m.target, m.unit)}` : "" })}</span> : null}
        </div>
      )}
      {compact || plain ? null : row.status === "rest" ? <span className="status">{t("habit.say.rest")}</span> : type === "status" && row.status ? <span className="status">{t(`habit.say.${row.status}`)}</span> : note ? <span className="status">{note}</span> : null}
      {!compact && did && type === "status" && !!habit.fields?.length && (
        <div className="fields two">
          {habit.fields.map((f) => (
            <label className="field" key={f.key}><span>{f.label}</span>
              <select value={row.extra[f.key] ?? ""} onChange={(e) => onChange({ ...row, extra: { ...row.extra, [f.key]: e.target.value } })}>
                <option value="">—</option>
                {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </label>
          ))}
        </div>
      )}
      {!compact && row.status === "no" && type === "status" && (
        <input key="r" type="text" maxLength={120} placeholder={t("habit.reason")} aria-label={t("habit.reason")}
          defaultValue={row.reason} onBlur={(e) => e.target.value !== row.reason && onChange({ ...row, reason: e.target.value })} />
      )}
    </div>
  );
}

/**
 * An answer in words. What is being typed is shown from here: the saved copy comes back a moment
 * later and without the space at the end, and would pull the cursor along.
 */
function Words({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { t } = useI18n();
  const [text, setText] = useState(value), typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(value); }, [value]);
  return (
    <textarea className="short" maxLength={1000} aria-label={label} placeholder={t("own.textPh")} value={text}
      onFocus={() => { typing.current = true; }} onBlur={() => { typing.current = false; setText(value); }}
      onChange={(e) => { setText(e.target.value); onChange(e.target.value); }} />
  );
}

/** From one time to another; it counts as an answer once both are there. */
function Span({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const { t } = useI18n();
  // One end alone isn't stored, so it waits here for the other.
  const [ends, setEnds] = useState(() => spanEnds(value));
  useEffect(() => { if (value) setEnds(spanEnds(value)); }, [value]);
  const set = (i: 0 | 1, v: string) => { const next: [string, string] = i ? [ends[0], v] : [v, ends[1]]; setEnds(next); onChange(next[0] && next[1] ? joinSpan(...next) : ""); };
  const len = ends[0] && ends[1] ? spanMinutes(joinSpan(...ends)) : null;
  return (
    <div className="time-row">
      <label><span>{t("own.from")}</span><input type="time" aria-label={`${label}: ${t("own.from")}`} value={ends[0]} onChange={(e) => set(0, e.target.value)} /></label>
      <label><span>{t("own.to")}</span><input type="time" aria-label={`${label}: ${t("own.to")}`} value={ends[1]} onChange={(e) => set(1, e.target.value)} /></label>
      {len != null && <span className="status">{hmin(len)} {t("an.u.h")}</span>}
    </div>
  );
}
