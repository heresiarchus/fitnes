import { type ReactNode, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useToday } from "../clock";
import { Art, type ArtName, artOf } from "../components/Art";
import { Head } from "../components/Head";
import { ViewLink } from "../components/ViewLayout";
import { WeekCard } from "../components/WeekCard";
import { useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { datesBetween } from "../lib/analytics";
import { addDays, iso } from "../lib/date";
import { goodDays } from "../lib/goodDay";
import { listText, topOf } from "../lib/goodText";
import { markOf } from "../lib/habits";
import { ownValue } from "../lib/own";
import { period } from "../lib/periods";
import type { DaysMap, Settings } from "../lib/types";
import { inView, viewOf } from "../lib/view";
import { morph } from "../morph";
import { healthSections } from "./analytics/health";
import { makeKit } from "./analytics/kit";
import { type Area, AREA_METRICS, AREAS, initialPeriod, type PageId, type PeriodState } from "./analytics/metrics";
import { moveSections } from "./analytics/move";
import { PeriodBar } from "./analytics/PeriodBar";
import { sleepSections } from "./analytics/sleep";
import { weightSections } from "./analytics/weight";
import { MetricView } from "./MetricPage";

/** The section each metric of the health page goes with; the other metrics are always there. */
const METRIC_PART: Partial<Record<PageId, string>> = { pulse: "hr", bp: "bp", feel: "feel" };

const AREA_ICON: Record<Area, ArtName> = { move: "move", weight: "weight", sleep: "moon", health: "heart" };
/** Analytics start: the week, the areas, own fields, the calendar and reports, as the person has put them. */
export function MorePage({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n(), today = useToday(), diary = useItems("diary");
  const top = useMemo(() => topOf(goodDays(days, settings, diary ?? [], today).helps), [days, settings, diary, today]);
  // Those put away stay reachable while there is something to see.
  const own = settings.habits.filter((h) => !h.gone && (h.enabled || Object.values(days).some((d) => markOf(d, h.id))));
  const last30 = datesBetween(iso(addDays(new Date(), -29)), iso(new Date()));
  const row = (id: string, to: string, icon: ArtName, title: MessageKey, sub?: MessageKey, text?: string) => (
    <Link key={id} className="menu-row" to={to}>
      <span className="card-ic"><Art name={icon} /></span>
      <span className="menu-t"><b>{t(title)}</b>{(text || sub) && <small>{text ?? t(sub!)}</small>}</span><span className="menu-go" aria-hidden="true">›</span>
    </Link>
  );
  const parts: Record<string, ReactNode> = {
    ...Object.fromEntries(AREAS.map((a) => [`more.${a}`, row(a, `/more/${a}`, AREA_ICON[a], `an.area.${a}` as MessageKey, `an.areaSub.${a}` as MessageKey)])),
    "more.good": row("good", "/more/good", "sun", "good.title", "good.sub", top.sure ? t("good.subTop", { list: listText(top.fs.slice(0, 2), t, lang) }) : undefined),
    "more.calendar": row("calendar", "/history", "calendar", "more.calendar", "more.calendarSub"),
    "more.list": row("list", "/history?view=list", "diary", "more.list"),
    "more.reports": row("reports", "/reports", "table", "more.reports", "more.reportsSub"),
    "more.week": <WeekCard key="week" days={days} settings={settings} />,
    "more.own": own.length > 0 && (
      <section className="block menu" key="own">
        <div className="menu-h"><Head title={t("own.pageTitle")} /></div>
        {own.map((h) => (
          <Link key={h.id} className="menu-row" to={`/more/own/${encodeURIComponent(h.id)}`}>
            <span className="card-ic"><Art name={artOf(h)} /></span>
            <span className="menu-t"><b>{h.title}</b><small>{t("own.answers30", { n: last30.filter((d) => ownValue(h, days[d]) != null).length })}</small></span><span className="menu-go" aria-hidden="true">›</span>
          </Link>
        ))}
      </section>
    ),
  };
  // Rows that follow one another share a card, unless one is about the days and the next about the records.
  const cards: string[][] = [];
  for (const id of viewOf(settings, "more")) {
    const kind = CARD.has(id) ? id : RECORDS.has(id) ? "records" : "areas", last = cards.at(-1);
    if (last?.[0] === kind) last.push(id); else cards.push([kind, id]);
  }
  return (
    <>
      <header className="page-head"><h1>{t("more.allTitle")}</h1></header>
      {cards.map(([kind, ...ids]) => (CARD.has(kind) ? parts[kind] : <section className="block menu" key={ids[0]}>{ids.map((id) => parts[id])}</section>))}
      <ViewLink list="more" />
    </>
  );
}
/** Parts that are a card by themselves; the others are rows. */
const CARD = new Set(["more.week", "more.own"]), RECORDS = new Set(["more.calendar", "more.list", "more.reports"]);

/**
 * One area (move, weight, sleep, health): its metric's chart on top, then the details and links,
 * all for the period chosen in the one row above.
 */
export function AreaPage({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { area: raw } = useParams();
  const { t } = useI18n();
  const [sp, setSp] = useSearchParams();
  const state = useLocation().state as { back?: string; tile?: string } | null;
  const navigate = useNavigate();
  const [st, setSt] = useState<PeriodState>(initialPeriod);
  const [view, setView] = useState<"chart" | "cal">("chart");
  const first = useMemo(() => Object.keys(days).sort()[0], [days]);
  if (!raw || !AREAS.includes(raw as Area)) return <Navigate to="/more" replace />;
  const area = raw as Area;
  // A metric goes with its section; one opened by a link is there all the same.
  const asked = AREA_METRICS[area].find((m) => m === sp.get("m")), kept = AREA_METRICS[area].filter((m) => m === asked || inView(settings, `${area}.${METRIC_PART[m] ?? m}`));
  const metrics = kept.length ? kept : AREA_METRICS[area];
  const pid = asked ?? metrics[0];
  const p = period(st.span, st.offset, { first, ...st.custom });
  const change = (s: PeriodState) => { setSt(s); if (s.span !== "month") setView("chart"); };
  const fromHome = !!state?.back;
  // Home is the page before this one: going back finds it where it was left, and the card
  // shrinks into the tile it grew from.
  const home = (e: React.MouseEvent) => {
    if (!fromHome || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    morph(state?.tile ? document.querySelector<HTMLElement>(".mmain") : null, () => navigate(-1), `.tile[data-tile="${state?.tile}"]`);
  };
  return (
    <>
      <header className="page-head">
        <Link className="back" to={state?.back ?? "/more"} onClick={home}>{t(fromHome ? "an.back" : "an.backMore")}</Link>
        <div className="head-line mhead"><span className="card-ic"><Art name={AREA_ICON[area]} /></span><h1>{t(`an.area.${area}` as MessageKey)}</h1></div>
        {metrics.length > 1 && (
          <div className="seg full" role="radiogroup" aria-label={t("an.metric")}>
            {metrics.map((m) => <button key={m} type="button" role="radio" aria-checked={pid === m} className={pid === m ? "on" : ""} onClick={() => setSp({ m }, { replace: true, state })}>{t(`an.m.${m}` as MessageKey)}</button>)}
          </div>
        )}
      </header>
      <PeriodBar st={st} p={p} onChange={change} />
      <MetricView days={days} settings={settings} pid={pid} p={p} st={st} onChange={change} view={view} setView={setView} />
      <AreaDetails area={area} dates={p.dates} days={days} settings={settings} />
      <ViewLink list={area} />
    </>
  );
}

/** Sections that look at more than the chosen days, so they stay when those are empty. */
const OWN_DAYS = new Set(["weight.trail", "sleep.ribbon"]);

/** The detail sections of an area for the given days: those the person keeps, in their order. */
function AreaDetails({ area, dates, days, settings }: { area: Area; dates: string[]; days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const workouts = useItems("workout") ?? [];
  const diaryItems = useItems("diary") ?? [];
  const all = useMemo(() => Object.keys(days).filter((d) => !days[d].deleted).sort(), [days]);
  const kit = makeKit({ t, lang, days, settings, dates, all });
  const sections = area === "move" ? moveSections(kit, workouts) : area === "weight" ? weightSections(kit) : area === "sleep" ? sleepSections(kit) : healthSections(kit, diaryItems);
  const any = dates.some((d) => days[d]), parts = new Map(sections.map((x) => [`${area}.${x.key}`, x]));
  return <>{viewOf(settings, area).filter((id) => any || OWN_DAYS.has(id)).map((id) => parts.get(id))}</>;
}
