import { habitField, inOrder, shown } from "./layout";
import type { BuiltInField, Habit, Settings } from "./types";

/*
 * What Overview and Analytics are made of. Every part has an id, "<list>.<part>"; whether it is there
 * and in which place is asked here. A part about something put away in the day's record is away too,
 * until the person turns it on here. Warnings and the day's landscape aren't parts: they always stay.
 */

export type ViewList = "home" | "tile" | "more" | "move" | "weight" | "sleep" | "health";
export const VIEW_LISTS: ViewList[] = ["home", "tile", "more", "move", "weight", "sleep", "health"];

const PARTS: Record<ViewList, string[]> = {
  home: ["memory", "modes", "duty", "habits", "summary", "tiles", "weather", "ask"],
  tile: ["steps", "sleepH", "weight", "activeMin", "activeKcal", "distanceKm"],
  more: ["week", "good", "move", "weight", "sleep", "health", "own", "calendar", "list", "reports"],
  move: ["rec", "zones", "wk", "act", "wo", "str", "links"],
  weight: ["trail", "plat", "bmi", "weeks", "energy", "links"],
  sleep: ["ribbon", "best", "rhythm", "links"],
  health: ["hr", "bp", "feel", "diary", "table"],
};
/** What a part is about: it goes away with the last of these fields. A part not named here depends on none. */
const ABOUT: Record<string, BuiltInField[]> = {
  "home.memory": ["diary"], "home.weather": ["feel"],
  "tile.steps": ["steps"], "tile.sleepH": ["sleep"], "tile.weight": ["weight"], "tile.activeMin": ["steps", "workouts"],
  "more.good": ["feel", "diary"], "more.move": ["steps", "workouts", "strength"], "more.weight": ["weight"], "more.sleep": ["sleep"],
  "move.rec": ["steps"], "move.zones": ["steps"], "move.wk": ["steps"], "move.act": ["steps", "workouts"], "move.wo": ["workouts"], "move.str": ["strength"],
  "health.hr": ["restingHr"], "health.bp": ["bpAm", "bpPm"], "health.feel": ["feel", "energyAm", "energyPm", "ill", "pain"], "health.diary": ["diary"],
};

const tileOf = (h: Pick<Habit, "id">) => `tile.${habitField(h)}`;
/** The question whose tile this is, if it is one of the person's own. */
export const habitOfTile = (s: Settings, id: string) => s.habits.find((h) => tileOf(h) === id);

/** The parts of a list in the person's order, the hidden ones too. */
export const partsOf = (s: Settings, list: ViewList): string[] =>
  inOrder([...PARTS[list].map((p) => `${list}.${p}`), ...(list === "tile" ? s.habits.filter((h) => h.enabled && !h.gone).map(tileOf) : [])], (x) => x, s.viewOrder);

const hasGoal = (s: Settings, tile: string) => s.goals.some((g) => g.on && g.target > 0 && `tile.${g.metric}` === tile);
/** Whether a part is there before the person has said anything about it. */
function usual(s: Settings, id: string): boolean {
  if (hasGoal(s, id)) return true;
  // They mirror the steps, so they come only as goals.
  if (id === "tile.activeKcal" || id === "tile.distanceKm") return false;
  if (id === "tile.weight" && s.hideWeight) return false;
  return !ABOUT[id] || ABOUT[id].some((f) => shown(s, f));
}
export function inView(s: Settings, id: string): boolean {
  const h = habitOfTile(s, id);
  return h ? !!h.tile : s.view?.[id] ?? usual(s, id);
}
/** What of a list is on the screen, in order. */
export const viewOf = (s: Settings, list: ViewList): string[] => partsOf(s, list).filter((id) => inView(s, id));

/** Turned on by hand, so it is there even without data. */
export const askedFor = (s: Settings, id: string) => s.view?.[id] === true;

/** A part shown or hidden: what to save. A choice that is the usual one isn't kept, so a goal set later still brings its tile. */
export function withPart(s: Settings, id: string, on: boolean): Partial<Settings> {
  const own = habitOfTile(s, id);
  if (own) return { habits: s.habits.map((h) => (h === own ? { ...h, tile: on || undefined } : h)) };
  const { [id]: _, ...view } = s.view ?? {};
  return { view: on === usual(s, id) ? view : { ...view, [id]: on } };
}
/** One step up (-1) or down (1) within its list: what to save, or nothing at the edge. */
export function movedPart(s: Settings, id: string, by: -1 | 1): Partial<Settings> {
  const all = VIEW_LISTS.map((l) => partsOf(s, l)), list = all.find((x) => x.includes(id));
  const i = list?.indexOf(id) ?? -1, j = i + by;
  if (!list || i < 0 || j < 0 || j >= list.length) return {};
  [list[i], list[j]] = [list[j], list[i]];
  return { viewOrder: all.flat() };
}
/** Tiles across the whole width. One stands out, two still do; with more of them nothing would. */
const BIG = 2;
export const bigTiles = (s: Settings): string[] => s.bigTiles ?? viewOf(s, "tile").slice(0, 1);
/** A tile made big or usual: what to save. A third one takes the place of the one chosen first. */
export function withBig(s: Settings, id: string, on: boolean): Partial<Settings> {
  const seen = viewOf(s, "tile"), rest = bigTiles(s).filter((x) => x !== id && seen.includes(x));
  return { bigTiles: on ? [...rest, id].slice(-BIG) : rest };
}
/** Tiles in rows of two, big ones in rows of their own: nobody is left with an empty place beside it. */
export function tileRows(ids: string[], big: string[]): { id: string; size: "big" | "wide" | "half" }[] {
  const out: ReturnType<typeof tileRows> = [], rest = [...ids];
  while (rest.length) {
    const id = rest.shift()!;
    if (big.includes(id)) { out.push({ id, size: "big" }); continue; }
    // Its neighbour: the next usual one, even if a big one stands before it.
    const i = rest.findIndex((x) => !big.includes(x));
    out.push({ id, size: i < 0 ? "wide" : "half" });
    if (i >= 0) out.push({ id: rest.splice(i, 1)[0], size: "half" });
  }
  return out;
}

export const changedView = (s: Settings) => !!s.viewOrder?.length || !!s.bigTiles || s.hideWeight || Object.entries(s.view ?? {}).some(([id, on]) => on !== usual({ ...s, hideWeight: false }, id));
/** Back to the usual pages; the tiles of own fields stay, they belong to the fields. */
export const usualView = (): Partial<Settings> => ({ view: undefined, viewOrder: undefined, bigTiles: undefined, hideWeight: false });
