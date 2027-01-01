import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { updateSettings } from "../db";
import { type MessageKey, type TFn, useI18n } from "../i18n";
import type { Settings } from "../lib/types";
import { bigTiles, changedView, habitOfTile, inView, movedPart, partsOf, usualView, VIEW_LISTS, type ViewList, viewOf, withBig, withPart } from "../lib/view";
import { ask } from "./Ask";
import type { ArtName } from "./Art";
import { Card } from "./Card";

/** Parts are called as their own titles say; those without one are named here. */
const NAMES: Record<string, MessageKey> = {
  "home.memory": "view.memory", "home.modes": "mode.today", "home.duty": "view.duty", "home.habits": "habit.title", "home.summary": "wk.title", "home.tiles": "tile.title", "home.weather": "view.weather", "home.ask": "q.title",
  "tile.steps": "goal.steps", "tile.sleepH": "goal.sleepH", "tile.weight": "cal.day.weight", "tile.activeMin": "goal.activeMin", "tile.activeKcal": "goal.activeKcal", "tile.distanceKm": "goal.distanceKm",
  "more.week": "view.weekCard", "more.good": "good.title", "more.move": "an.area.move", "more.weight": "an.area.weight", "more.sleep": "an.area.sleep", "more.health": "an.area.health",
  "more.own": "own.pageTitle", "more.calendar": "more.calendar", "more.list": "more.list", "more.reports": "more.reports",
  "move.rec": "more.records", "move.zones": "more.zones", "move.wk": "more.weekdays", "move.act": "more.activity", "move.wo": "more.workouts", "move.str": "more.strength", "move.links": "more.links",
  "weight.trail": "trail.title", "weight.plat": "more.plateau", "weight.bmi": "more.bmi", "weight.weeks": "more.weeksBW", "weight.energy": "more.energy", "weight.links": "more.links",
  "sleep.ribbon": "rib.title", "sleep.best": "more.bestSleep", "sleep.rhythm": "more.sleepRhythm", "sleep.links": "more.links",
  "health.hr": "an.m.pulse", "health.bp": "an.m.bp", "health.feel": "more.feelTitle", "health.diary": "more.diary", "health.table": "more.table",
};
/** Why a part that is on may not be on the screen today. */
const NOTES: Record<string, MessageKey> = { "home.memory": "view.memoryNote", "home.modes": "view.modesNote", "home.duty": "view.dutyNote", "home.summary": "view.summaryNote", "home.ask": "view.askNote", "tile.sleepH": "view.dataNote", "tile.activeMin": "view.dataNote" };
const ICON: Record<ViewList, ArtName> = { home: "view", tile: "widget", more: "table", move: "move", weight: "weight", sleep: "moon", health: "heart" };
const partName = (s: Settings, id: string, t: TFn) => habitOfTile(s, id)?.title ?? t(NAMES[id]);

/** The way from a page to where it is put together. */
export function ViewLink({ list }: { list: ViewList }) {
  const { t } = useI18n();
  return <Link className="link view-link" to={`/settings/view?p=${list}`}>{t(list === "home" ? "view.editHome" : "view.edit")}</Link>;
}

/** What Overview and Analytics show, and in which order. */
export function ViewLayout({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const [sp] = useSearchParams();
  const from = sp.get("p");
  // Opened from a page: its own list is unfolded and in sight.
  useEffect(() => { if (from && from !== "home") document.getElementById(`view-${from}`)?.scrollIntoView(); }, [from]);
  async function reset() {
    if (await ask({ title: t("view.resetQ"), text: t("view.resetText"), yes: t("lay.reset") })) void updateSettings(usualView());
  }

  return (
    <>
      {VIEW_LISTS.map((list) => {
        const parts = partsOf(settings, list), n = viewOf(settings, list).length;
        return (
          <Card key={list} id={`view-${list}`} icon={ICON[list]} title={t(`view.l.${list}`)} status={{ text: `${n}/${parts.length}` }} fold open={list === (from ?? "home")}>
            <ul className="view-parts">
              {parts.map((id, i) => {
                const name = partName(settings, id, t), on = inView(settings, id), big = bigTiles(settings).includes(id), note = on && settings.view?.[id] == null && NOTES[id];
                return (
                  <li key={id}>
                    <label className="check"><input type="checkbox" checked={on} onChange={() => void updateSettings((s) => withPart(s, id, !on))} /><span>{name}{note && <small>{t(note)}</small>}</span></label>
                    {list === "tile" && on && <button type="button" className={"pill big-tile" + (big ? " on" : "")} aria-pressed={big} aria-label={`${name}: ${t("view.big")}`} onClick={() => void updateSettings((s) => withBig(s, id, !big))}>{t("view.big")}</button>}
                    <span className="lay-move">
                      <button type="button" aria-label={`${name}: ${t("lay.up")}`} disabled={i === 0} onClick={() => void updateSettings((s) => movedPart(s, id, -1))}>↑</button>
                      <button type="button" aria-label={`${name}: ${t("lay.down")}`} disabled={i === parts.length - 1} onClick={() => void updateSettings((s) => movedPart(s, id, 1))}>↓</button>
                    </span>
                  </li>
                );
              })}
            </ul>
            {list === "tile" && <small className="lay-note">{t("view.bigNote")}</small>}
          </Card>
        );
      })}
      {changedView(settings) && <div className="actions"><button type="button" onClick={() => void reset()}>{t("lay.reset")}</button></div>}
    </>
  );
}
