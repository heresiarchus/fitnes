import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm } from "../lib/date";
import { fmt, fmtInt, fmtKg } from "../lib/format";
import { isPlain } from "../lib/habits";
import { answerText } from "../lib/own";
import { exerciseName } from "../lib/report";
import { bpIsHigh } from "../lib/stats";
import type { DayEntry, Settings } from "../lib/types";
import { BP_SLOTS, PAIN_AREAS } from "../lib/types";
import { Head } from "./Head";

/** Everything written down for a day. `plain`: a part of a page that already names the day and leads to its record; nothing at all while the day is empty. */
export function DayFacts({ date, day, settings, plain }: { date: string; day: DayEntry | undefined; settings: Settings; plain?: boolean }) {
  const { t, lang } = useI18n();
  const diary = (useItems("diary") ?? []).filter((x) => x.date === date);
  const rows: [string, ReactNode][] = [];
  if (day) {
    if (day.weight != null) rows.push([t("cal.day.weight"), `${fmtKg(day.weight, lang)} ${t("common.kg")}${(day.weightCond ?? "morning") === "morning" ? "" : " " + t("history.notMorning")}`]);
    if (day.steps != null) rows.push([t("cal.day.steps"), fmtInt(day.steps, lang)]);
    if (day.walkMin) rows.push([t("cal.day.walk"), `${day.walkMin} ${t("common.min")} · ${t(`form.walkInt.${day.walkIntensity ?? "light"}` as MessageKey)}`]);
    if (day.cardioMin) rows.push([t("cal.day.cardio"), `${day.cardioMin} ${t("common.min")}${day.cardioWhat ? " · " + day.cardioWhat : ""}`]);
    if (day.strength?.length) rows.push([t("cal.day.strength"), (
      <ul className="plain">{day.strength.map((e, i) => <li key={i}>{exerciseName(t, e)} {e.sets}×{e.reps}{e.kg != null ? ` · ${fmt(e.kg, lang)} ${t("common.kg")}` : ""}</li>)}</ul>
    )]);
    if (day.bp) rows.push([t("cal.day.bp"), (
      <ul className="plain">{BP_SLOTS.filter((s) => day.bp?.[s]).map((s) => {
        const v = day.bp![s]!;
        const high = v.sys != null && v.dia != null && bpIsHigh({ sys: v.sys, dia: v.dia, pulse: null }, settings.bpMark);
        return <li key={s}>{t(`form.bp.${s}` as MessageKey)}: <span className={"num" + (high ? " high" : "")}>{v.sys ?? "?"}/{v.dia ?? "?"}</span>{v.pulse != null ? " · " + t("cal.pulse", { p: v.pulse }) : ""}</li>;
      })}</ul>
    )]);
    if (day.pain && Object.keys(day.pain).length) rows.push([t("cal.day.pain"), PAIN_AREAS.map((a) => day.pain?.[a] ?? "—").join(" / ")]);
    if (day.flags?.length) rows.push([t("cal.day.flags"), <span className="high">{day.flags.map((f) => t(`flag.${f}` as MessageKey)).join(", ")}</span>]);
    if (day.bpEpisodes?.length) rows.push([t("cal.day.bpEpisodes"), (
      <ul className="plain">{day.bpEpisodes.map((v, i) => <li key={i}>{v.time}: <span className="num">{v.sys ?? "?"}/{v.dia ?? "?"}</span>{v.pulse != null ? " · " + t("cal.pulse", { p: v.pulse }) : ""}</li>)}</ul>
    )]);
    const own = (day.habitLog ?? []).map((m) => ({ m, h: settings.habits.find((x) => x.id === m.habitId) })), habits = own.filter(({ h }) => !h || !isPlain(h));
    if (habits.length) rows.push([t("cal.day.habits"), (
      <ul className="plain">{habits.map(({ m, h }) => <li key={m.habitId}>{h?.title ?? m.habitId}: {answerText(h, m, t, lang)}{m.detail ? ` · ${m.detail}` : ""}{m.reasonIfNo ? ` · ${m.reasonIfNo}` : ""}</li>)}</ul>
    )]);
    for (const { m, h } of own) if (h && isPlain(h)) rows.push([h.title, answerText(h, m, t, lang)]);
    const ctx = [
      day.dayType ? t(`ctx.dayType.${day.dayType}` as MessageKey) : "",
      day.partnerHere != null ? `${t("ctx.partner").toLowerCase()}: ${t(day.partnerHere ? "ctx.yes" : "ctx.no")}` : "",
      day.nightEpisode ? t("ctx.episode").toLowerCase() + (day.episodeNote ? ` (${day.episodeNote})` : "") : "",
    ].filter(Boolean);
    if (ctx.length) rows.push([t("cal.day.context"), ctx.join(" · ")]);
    if (day.energyAm != null || day.energyPm != null) rows.push([t("cal.day.energy"), `${day.energyAm ?? "—"} / ${day.energyPm ?? "—"}`]);
    if (day.sleepMin) rows.push([t("cal.day.sleep"), `${Math.floor(day.sleepMin / 60)}:${String(day.sleepMin % 60).padStart(2, "0")}${day.sleepStart && day.sleepEnd ? ` · ${day.sleepStart}–${day.sleepEnd}` : ""}`]);
    if (day.restingHr) rows.push([t("cal.day.restingHr"), String(day.restingHr)]);
    if (day.feel != null) rows.push([t("form.feel"), `${day.feel} / 5`]);
    if (day.positive) rows.push([t("form.positive"), day.positive]);
    if (day.note) rows.push([t("cal.day.note"), day.note]);
  }
  // The day's good thing is in the diary too: it is told once.
  const told = diary.filter((x) => !day?.positive || x.id !== "dd-" + date);
  if (told.length) rows.push([t("diary.title"), <ul className="plain">{told.map((x) => <li key={x.id}>{x.event}{x.rating != null ? ` · ${x.rating}/10` : ""}</li>)}</ul>]);
  if (plain && !rows.length) return null;
  return (
    <section className="block" data-c="diary">
      {plain ? <Head icon="diary" title={t("day.facts")} /> : <Head title={<span className="num-h">{ddmm(date)}.{date.slice(0, 4)}</span>} />}
      {rows.length ? (
        <dl className="detail">{rows.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      ) : <p className="empty">{t("cal.noEntry")}</p>}
      {!plain && <Link className="btn block" to={`/log?date=${date}`}>{day ? t("cal.openDay") : t("cal.addEntry")}</Link>}
    </section>
  );
}
