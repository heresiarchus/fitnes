import { type MouseEvent, type ReactNode, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import { ddmm } from "../lib/date";
import { fmt, fmtInt, fmtKg, hmin } from "../lib/format";
import type { DaysMap, Settings } from "../lib/types";
import { mainGoal, type Tile, type TileId, weekTiles } from "../lib/week";
import { morph } from "../morph";
import { Burst, useCheer } from "./Cheer";
import { METRIC_PAGE } from "./Hero";
import { useWidth } from "./useWidth";
import { WeekWeather } from "./WeekWeather";

const PAGE: Record<TileId, string> = { ...METRIC_PAGE, weight: "/more/weight?m=weight" };
const NAME: Record<TileId, MessageKey> = {
  steps: "goal.steps", sleepH: "goal.sleepH", weight: "cal.day.weight", activeMin: "goal.activeMin", activeKcal: "goal.activeKcal", distanceKm: "goal.distanceKm",
};

/** Today beside the six days before it, one tile per measure. A tap opens that measure in Analytics. */
export function WeekTiles({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const today = useToday();
  const tiles = weekTiles(days, settings, today);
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
      return x.done ? t("tile.met", { g }) : t("tile.of", { g, p: x.pct! });
    }
    if (x.id === "weight") {
      if (!x.last) return t("tile.noWeek");
      if (x.last.date !== today) return t("tile.weighed", { d: ddmm(x.last.date) });
      const first = x.week.find((v) => v != null)!;
      const d = Math.round((x.last.v - first) * 10) / 10;
      return x.before == null ? "" : d === 0 ? t("tile.same") : t("tile.week", { d: `${d > 0 ? "+" : "−"}${fmt(Math.abs(d), lang)}` });
    }
    if (x.before == null) return "";
    return t("tile.avg", { v: show(x.id, x.before) });
  };

  return (
    <section className="tiles" aria-label={t("tile.title")}>
      <div className="head-row"><h2>{t("tile.title")}</h2><Link className="link" to="/settings/goals">{t("tile.goals")}</Link></div>
      <div className="tile-grid">
        {tiles.map((x) => (
          <TileLink key={x.id} id={x.id} done={x.done} cheers={x.done && x.id !== main} today={today}>
            <span>{t(NAME[x.id])}</span>
            {value(x)}
            {x.id === "weight" ? <Dots week={x.week} /> : <Bars week={x.week} top={x.goal ?? 0} />}
            <small>{note(x)}</small>
          </TileLink>
        ))}
      </div>
      <WeekWeather days={days} />
    </section>
  );
}

/** One tile. It grows into its page on a tap, and its goal, once reached, is celebrated on it. */
function TileLink({ id, done, cheers, today, children }: { id: TileId; done: boolean; /** The main goal has its celebration on the logo above. */ cheers: boolean; today: string; children: ReactNode }) {
  const navigate = useNavigate();
  const box = useRef<HTMLAnchorElement>(null);
  const cheer = useCheer(box, id, cheers, today);
  const state = { back: "/", tile: id };
  const open = (e: MouseEvent) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    morph(box.current, () => navigate(PAGE[id], { state }), ".mmain");
  };
  return <Link ref={box} className={"tile" + (done ? " done" : "")} data-c={id} to={PAGE[id]} state={state} onClick={open}>{children}{cheer && <Burst />}</Link>;
}

const H = 44;

/** Seven bars from zero, today's in full colour. A day without data is a dash on the floor. */
function Bars({ week, top }: { week: (number | null)[]; top: number }) {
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
function Dots({ week }: { week: (number | null)[] }) {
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
