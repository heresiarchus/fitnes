import { type MouseEvent, type ReactNode, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { type MessageKey, useI18n } from "../i18n";
import { addDays, ddmm, iso, parseIso } from "../lib/date";
import { fmt, fmtInt, fmtKg, hmin } from "../lib/format";
import { isHabit, markOf } from "../lib/habits";
import { mean, present, sum } from "../lib/analytics";
import { answerText, kindOf, meets, ownNumber, ownSeries } from "../lib/own";
import type { DaysMap, Habit, Settings } from "../lib/types";
import { mainGoal, type Tile, type TileId, weekTiles } from "../lib/week";
import { habitOfTile, tileRows, viewOf } from "../lib/view";
import { morph } from "../morph";
import { Burst, useCheer } from "./Cheer";
import { METRIC_PAGE } from "./Hero";
import { useWidth } from "./useWidth";

const PAGE: Record<TileId, string> = { ...METRIC_PAGE, weight: "/more/weight?m=weight" };
export const TILE_NAME: Record<TileId, MessageKey> = {
  steps: "goal.steps", sleepH: "goal.sleepH", weight: "cal.day.weight", activeMin: "goal.activeMin", activeKcal: "goal.activeKcal", distanceKm: "goal.distanceKm",
};

/** A day beside the six before it, one tile per measure. A tap opens that measure in Analytics. */
export function WeekTiles({ days, settings, date, past, back }: { days: DaysMap; settings: Settings; date: string; /** Not today: the day is over, and nothing is celebrated. */ past: boolean; /** The page to come back to. */ back: string }) {
  const { t, lang } = useI18n();
  const tiles = weekTiles(days, settings, date);
  const main = mainGoal(settings)?.metric;

  const show = (id: TileId, v: number) => (id === "sleepH" ? hmin(v * 60) : id === "weight" ? fmtKg(v, lang) : id === "distanceKm" ? fmt(v, lang) : fmtInt(v, lang));
  const unit = (id: TileId) => (id === "weight" ? t("common.kg") : id === "activeMin" ? t("common.min") : id === "activeKcal" ? t("an.u.kcal") : id === "distanceKm" ? t("an.u.km") : "");
  const value = (x: Tile) => {
    const v = x.id === "weight" ? x.last?.v : x.today;
    if (v != null) return <b>{show(x.id, v)}{unit(x.id) && <i> {unit(x.id)}</i>}</b>;
    return <b>—</b>;
  };
  const note = (x: Tile) => {
    if (x.goal != null) {
      const g = x.id === "sleepH" ? `${fmt(x.goal, lang, x.goal % 1 ? 1 : 0)} ${t("an.u.h")}` : fmt(x.goal, lang, x.goal % 1 ? 1 : 0).replace(/\B(?=(\d{3})+$)/g, " ");
      return x.done ? t("tile.met", { g }) : t(past ? "tile.short" : "tile.of", { left: show(x.id, x.goal - (x.today ?? 0)) });
    }
    if (x.id === "weight") {
      if (!x.last) return t("tile.noWeek");
      if (x.last.date !== date) return t("tile.weighed", { d: ddmm(x.last.date) });
      const first = x.week.find((v) => v != null)!;
      const d = Math.round((x.last.v - first) * 10) / 10;
      return x.before == null ? "" : d === 0 ? t("tile.same") : t("tile.week", { d: `${d > 0 ? "+" : "−"}${fmt(Math.abs(d), lang)}` });
    }
    if (x.before == null) return "";
    return t("tile.avg", { v: show(x.id, x.before) });
  };

  // Built-in tiles without data have no place; with all of them put away there is no heading either.
  const seen = viewOf(settings, "tile").map((id) => ({ id, own: habitOfTile(settings, id), x: tiles.find((y) => `tile.${y.id}` === id) })).filter((v) => v.own || v.x);
  if (!seen.length) return null;
  const rows = tileRows(seen.map((v) => v.id), settings.bigTiles ?? [seen[0].id]);
  return (
    <section className="tiles" aria-label={t(past ? "tile.titlePast" : "tile.title")}>
      <div className="head-row"><h2>{t(past ? "tile.titlePast" : "tile.title")}</h2><Link className="link" to="/settings/goals">{t("tile.goals")}</Link></div>
      <div className="tile-grid">
        {rows.map(({ id, size }) => {
          const { own, x } = seen.find((v) => v.id === id)!;
          if (own) return <OwnTile key={id} h={own} days={days} date={date} past={past} back={back} size={size} />;
          return x && (
            <TileLink key={x.id} size={size} id={x.id} hue={x.id} to={PAGE[x.id]} done={x.done} cheers={x.done && !past && x.id !== main} date={date} back={back}>
              <span>{t(TILE_NAME[x.id])}</span>
              {value(x)}
              {x.id === "weight" ? <Dots week={x.week} h={PLOT[size]} /> : <Bars week={x.week} top={x.goal ?? 0} h={PLOT[size]} />}
              <small>{note(x)}</small>
            </TileLink>
          );
        })}
      </div>
    </section>
  );
}

/** A question of the person's own: today's answer, and the week by days. */
function OwnTile({ h, days, date, past, back, size }: { h: Habit; days: DaysMap; date: string; past: boolean; back: string; size: Size }) {
  const { t, lang } = useI18n();
  const dates = Array.from({ length: 7 }, (_, i) => iso(addDays(parseIso(date), i - 6)));
  const week = ownSeries(h, days, dates), mark = markOf(days[date], h.id), kind = kindOf(h), goal = kind === "number" ? h.measure?.target : undefined, atMost = !!h.measure?.atMost;
  const now = week[6], before = present(week.slice(0, 6)), done = !!goal && !atMost && now != null && meets(h, now);
  const g = goal ? fmt(goal, lang, goal % 1 ? 1 : 0) : "";
  const note = goal ? (now == null ? t(atMost ? "own.limit" : "habit.target", { n: g, unit: "" }) : atMost ? t(meets(h, now) ? "own.within" : "own.over", { g }) : done ? t("tile.met", { g }) : t(past ? "tile.short" : "tile.of", { left: fmt(goal - now, lang, (goal - now) % 1 ? 1 : 0) }))
    : kind === "number" || kind === "time" || kind === "span" ? (before.length ? t("tile.avg", { v: ownNumber(h, mean(before)!, t, lang, kind === "time") }) : "")
    : t("own.weekDays", { n: sum(present(week)) });
  return (
    <TileLink size={size} id={h.id} hue={isHabit(h) ? "habits" : "own"} to={`/more/own/${encodeURIComponent(h.id)}`} done={done} cheers={done && !past} date={date} back={back}>
      <span className="clip">{h.title}</span>
      <b className={"clip" + (kind === "words" || kind === "pick" ? " words" : "")}>{mark ? answerText(h, mark, t, lang) : "—"}</b>
      {kind === "time" ? <Dots week={week} h={PLOT[size]} /> : <Bars week={week} top={goal ?? 0} h={PLOT[size]} />}
      <small>{note}</small>
    </TileLink>
  );
}

/** One tile. It grows into its page on a tap, and its goal, once reached, is celebrated on it. */
function TileLink({ size, id, hue, to, done, cheers, date, back, children }: { size: Size; id: string; hue: string; to: string; done: boolean; /** The main goal has its celebration on the logo above. */ cheers: boolean; date: string; back: string; children: ReactNode }) {
  const navigate = useNavigate();
  const box = useRef<HTMLAnchorElement>(null);
  const cheer = useCheer(box, id, cheers, date);
  const state = { back, tile: id };
  const open = (e: MouseEvent) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    morph(box.current, () => navigate(to, { state }), ".mmain");
  };
  return <Link ref={box} className={`tile ${size}` + (done ? " done" : "")} data-c={hue} data-tile={id} to={to} state={state} onClick={open}>{children}{cheer && <Burst />}</Link>;
}

/** How high the week is drawn on a tile. */
type Size = ReturnType<typeof tileRows>[number]["size"];
const PLOT: Record<Size, number> = { half: 44, wide: 44, big: 84 };

/** Seven bars from zero, today's in full colour. A day without data is a dash on the floor. */
function Bars({ week, top, h: H }: { week: (number | null)[]; top: number; h: number }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const hi = Math.max(top, ...week.map((v) => v ?? 0)) || 1, gap = 5, bw = (w - gap * 6) / 7;
  return (
    <div className="tile-w" ref={box} aria-hidden="true">
      {w > 0 && (
        <svg width={w} height={H}>
          {week.map((v, i) => {
            const h = v ? Math.max(4, (v / hi) * H) : 2;
            return <rect key={i} className={(i === 6 ? "on" : "") + (v ? "" : " no")} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={v ? 4 : 1} />;
          })}
        </svg>
      )}
    </div>
  );
}

/** Weight moves by a few hundred grams: bars from zero would all look the same, so it is a line. */
function Dots({ week, h: H }: { week: (number | null)[]; h: number }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const pts = week.map((v, i) => [i, v] as const).filter((q): q is readonly [number, number] => q[1] != null);
  const vs = pts.map((q) => q[1]), lo = Math.min(...vs), hi = Math.max(...vs), mid = (lo + hi) / 2, span = Math.max(1, hi - lo);
  const x = (i: number) => 6 + (i * (w - 12)) / 6, y = (v: number) => H / 2 - ((v - mid) / span) * (H - 14);
  return (
    <div className="tile-w" ref={box} aria-hidden="true">
      {w > 0 && (
        <svg width={w} height={H}>
          {!pts.length && <line className="none" x1="2" x2={w - 2} y1={H - 1} y2={H - 1} />}
          <polyline points={pts.map(([i, v]) => `${x(i)},${y(v)}`).join(" ")} />
          {pts.map(([i, v], n) => <circle key={i} className={n === pts.length - 1 ? "on" : ""} cx={x(i)} cy={y(v)} r={n === pts.length - 1 ? 5 : 2.5} />)}
        </svg>
      )}
    </div>
  );
}
