import { useDayPhase, useToday } from "../clock";
import { type MessageKey, useI18n } from "../i18n";
import type { DayPhase } from "../lib/date";
import { seasonOf } from "../lib/scene";
import { type Palette, PALETTES } from "../lib/types";
import { Picture, skyClass } from "./Landscape";

const TIMES = PALETTES.filter((p): p is DayPhase => p !== "auto");

/** The app's colours: they go with the day, or one part of it stays for good. */
export function ScenePicker({ value, onPick }: { value: Palette; onPick: (p: Palette) => void }) {
  const { t } = useI18n();
  const now = useDayPhase(), season = seasonOf(useToday());
  const small = (x: DayPhase, p: number, goal: boolean) => <span key={x} className={skyClass(x, season)}><Picture w={goal ? 260 : 130} h={120} phase={x} season={season} p={p} goal={goal} /></span>;
  return (
    <div className="scenes" role="radiogroup" aria-label={t("pal.title")}>
      {PALETTES.map((p) => (
        <button key={p} type="button" role="radio" aria-checked={value === p} className={"scene-opt" + (value === p ? " on" : "")} onClick={() => onPick(p)}>
          <i className="land" aria-hidden="true">{p === "auto" ? TIMES.map((x, i) => small(x, 0.3 + i * 0.13, false)) : small(p, 0.45, true)}</i>
          <b>{t(`pal.${p}` as MessageKey)}</b>
          {p === "auto" && <small>{t("pal.now", { what: t(`pal.now.${now}` as MessageKey) })}</small>}
        </button>
      ))}
    </div>
  );
}
