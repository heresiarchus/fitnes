import { useRef } from "react";
import { useMinutes } from "../clock";
import { useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { unitFor } from "../i18n/plural";
import { type DialEvent, dialEvents } from "../lib/dial";
import { fmt, fmtInt, fmtKg, hmin } from "../lib/format";
import { isPlain, markOf } from "../lib/habits";
import type { DayEntry, Settings } from "../lib/types";
import { workoutLabel } from "../lib/workoutName";
import { Head } from "./Head";

/** The ring with the arcs, and the dots on its outer edge, so neither hides the other. */
const C = 150, R = 123, RIM = 138;
/** Points closer than this (minutes) would lie on top of each other: they share one dot with a number. */
const NEAR = 32;
/** Midnight is at the bottom, noon at the top, the hours go clockwise. */
const at = (min: number, r: number): [number, number] => { const a = (min / 1440) * 2 * Math.PI + Math.PI / 2; return [+(C + r * Math.cos(a)).toFixed(2), +(C + r * Math.sin(a)).toFixed(2)]; };
function arc(from: number, to: number): string {
  const len = Math.max(8, (to - from + 1440) % 1440), [x, y] = at(from, R), [x2, y2] = at(from + len, R);
  return `M${x} ${y}A${R} ${R} 0 ${len > 720 ? 1 : 0} 1 ${x2} ${y2}`;
}
const cls = (e: DialEvent) => (e.kind === "sleep" ? "sleep" : e.kind === "workout" ? "move" : "mark");

/** What a time in the list belongs to, when the person may correct it. */
export type TimeOf = { kind: "weight" } | { kind: "habit"; id: string };

/**
 * The whole day on a 24-hour dial: sleep and workouts as arcs, moments as dots, a hand for now.
 * The list under it says the same in words, and there the times the app noted itself (when a
 * weight or a habit was marked) can be corrected. Shown once the day has something with a time.
 */
export function DayDial({ day, date, today, settings, canEdit, onTime }: {
  day: DayEntry | undefined; date: string; today: string; settings: Settings;
  canEdit: (x: TimeOf) => boolean;
  onTime: (x: TimeOf, time: string) => void;
}) {
  const { t, lang } = useI18n();
  const now = useMinutes();
  const workouts = (useItems("workout") ?? []).filter((w) => w.date === date);
  // When a plain question was answered says nothing about when something happened.
  const isDone = (id: string) => { const h = settings.habits.find((x) => x.id === id); return !h || !isPlain(h); };
  const events = dialEvents(day, workouts, isDone);
  // Clearing the only time must not take away the place where it can be set again.
  const shown = useRef(false);
  if (events.length) shown.current = true;
  const list = useRef<HTMLUListElement>(null), order = useRef<string[]>([]);
  if (!shown.current) return null;

  const goal = settings.goals.find((g) => g.metric === "steps" && g.on && g.target > 0)?.target;
  const title = (id: string) => settings.habits.find((h) => h.id === id)?.title ?? id;
  const answer = (id: string) => {
    const m = markOf(day, id), own = settings.habits.find((h) => h.id === id)?.measure?.unit, unit = own && m ? unitFor(Number(m.value), own) : own;
    if (!m) return "";
    return m.value != null && m.value !== "yes" ? `${m.value}${unit ? ` ${unit}` : ""}` : t(`habit.status.${m.status}` as MessageKey);
  };
  interface Line { key: string; cls: string; name: string; value: string; time: string; of?: TimeOf }
  const line = (e: DialEvent, i: number): Line => {
    const time = hmin(e.from), base = { key: `${e.kind}${i}`, cls: cls(e), time };
    switch (e.kind) {
      case "sleep": return { ...base, time: `${time}–${hmin(e.to!)}`, name: t("cal.day.sleep"), value: hmin(e.min) };
      case "workout": return { ...base, time: e.to === e.from ? time : `${time}–${hmin(e.to!)}`, name: workoutLabel(t, e.type), value: `${e.min} ${t("common.min")}` };
      case "weight": return { ...base, key: "weight", name: t("cal.day.weight"), value: `${fmtKg(e.kg, lang)} ${t("common.kg")}`, of: { kind: "weight" } };
      case "habit": return { ...base, key: "h:" + e.id, name: title(e.id), value: answer(e.id), of: { kind: "habit", id: e.id } };
      case "temp": return { ...base, name: t("dial.temp"), value: `${fmt(e.value, lang)} °C` };
      case "bp": return { ...base, name: t("cal.day.bp"), value: `${e.sys ?? "—"}/${e.dia ?? "—"}` };
    }
  };
  const lines = events.map(line);
  // Things that were done but have no time yet: the empty clock beside them is where it is set.
  const have = new Set(lines.map((l) => l.key));
  if (day?.weight != null && !have.has("weight") && canEdit({ kind: "weight" })) lines.push({ key: "weight", cls: "mark", time: "", name: t("cal.day.weight"), value: `${fmtKg(day.weight, lang)} ${t("common.kg")}`, of: { kind: "weight" } });
  for (const m of day?.habitLog ?? []) {
    const of = { kind: "habit" as const, id: m.habitId };
    if (isDone(m.habitId) && (m.status === "done" || m.status === "min") && !have.has("h:" + m.habitId) && canEdit(of)) lines.push({ key: "h:" + m.habitId, cls: "mark", time: "", name: title(m.habitId), value: answer(m.habitId), of });
  }
  // A line doesn't jump away from under the finger while its time is being changed.
  const editing = !!list.current?.contains(document.activeElement);
  if (editing) { const was = (k: string) => { const i = order.current.indexOf(k); return i < 0 ? 99 : i; }; lines.sort((a, b) => was(a.key) - was(b.key)); }
  order.current = lines.map((l) => l.key);

  const dots: { from: number; n: number }[] = [];
  for (const e of events) {
    if (cls(e) !== "mark") continue;
    const last = dots.at(-1);
    if (last && e.from - last.from <= NEAR) last.n++; else dots.push({ from: e.from, n: 1 });
  }
  const [hx, hy] = at(now, 106), [tx, ty] = at(now, 134);

  return (
    <section className="block dial-card">
      <Head title={t("dial.title")} help={t("dial.help")} />
      <svg className="dial" viewBox="0 0 300 300" role="img" aria-label={`${t("dial.title")}: ${lines.filter((l) => l.time).map((l) => `${l.name} ${l.time}`).join(", ")}`}>
        <circle className="ring" cx={C} cy={C} r={R} />
        {Array.from({ length: 24 }, (_, h) => { const big = h % 6 === 0, [a, b] = at(h * 60, big ? 104 : 103), [c, d] = at(h * 60, big ? 95 : 98); return <line key={h} className={"hour" + (big ? " big" : "")} x1={a} y1={b} x2={c} y2={d} />; })}
        {[0, 6, 12, 18].map((h) => { const [x, y] = at(h * 60, 80); return <text key={h} className="num" x={x} y={y + 5} textAnchor="middle">{h}</text>; })}
        {events.map((e, i) => (cls(e) === "mark" ? null : <path key={i} className={"arc " + cls(e)} d={arc(e.from, e.to!)} />))}
        {dots.map((d) => { const [x, y] = at(d.from, RIM); return <g key={d.from}><circle className="dot" cx={x} cy={y} r={d.n > 1 ? 10.5 : 8} />{d.n > 1 && <text className="dot-n" x={x} y={y + 4.5} textAnchor="middle">{d.n}</text>}</g>; })}
        {date === today && <line className="hand" x1={hx} y1={hy} x2={tx} y2={ty} />}
        {day?.steps != null && (
          <>
            <text className="mid" x={C} y="154" textAnchor="middle">{fmtInt(day.steps, lang)}</text>
            <text className="sub" x={C} y="176" textAnchor="middle">{goal ? t("dial.of", { g: fmtInt(goal, lang) }) : t("common.steps")}</text>
          </>
        )}
      </svg>
      <ul className="dial-list" ref={list}>
        {lines.map((l) => (
          <li key={l.key} className={l.cls + (l.of?.kind === "habit" ? " two" : "")}>
            {l.of && canEdit(l.of)
              ? <input type="time" value={l.time.padStart(l.time ? 5 : 0, "0")} aria-label={t("dial.time", { what: l.name })} onChange={(e) => onTime(l.of!, e.target.value)} />
              : <time>{l.time}</time>}
            <i aria-hidden="true" /><span>{l.name}</span><b>{l.value}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
