import { type MouseEvent, type ReactNode, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { HUES } from "../components/Brand";
import { Art, artOf } from "../components/Art";
import { MetricChart } from "../components/MetricChart";
import { dayMarks, useChartNotes } from "../components/useChartNotes";
import { type MessageKey, useI18n } from "../i18n";
import { type Bucket, change, diffMeans, type Grouping, group, linkStrength, mean, type MetricId, present, spearman, streaks, sum, type Vals } from "../lib/analytics";
import { ddmm, iso, parseIso } from "../lib/date";
import { fmt, fmtInt, monthName } from "../lib/format";
import { isHabit, isPlain, markOf } from "../lib/habits";
import { answerText, FAR, kindOf, laterOf, LINKED, meets, optionCounts, ownNumber, ownSeries } from "../lib/own";
import { period } from "../lib/periods";
import type { DaysMap, Habit, Settings } from "../lib/types";
import { morph } from "../morph";
import { initialPeriod, PeriodBar, type PeriodState, Tile, WeekdayBars } from "./MetricPage";
import { type Bag, bag, Quiet, Row, Sec } from "./MorePage";

/** How a difference in each measure is told: sleep in minutes, scores to one decimal. */
const TOLD: Partial<Record<MetricId, { by: number; dec: number; unit: MessageKey | null }>> = {
  steps: { by: 1, dec: 0, unit: "an.u.steps" }, sleep: { by: 60, dec: 0, unit: "an.u.min" }, pulse: { by: 1, dec: 0, unit: "an.u.bpm" },
};
/** Options compared with the other measures: the most frequent ones; rarer have too few days anyway. */
const OPTIONS_LINKED = 3;
/** Answers listed before "show all". */
const LISTED = 10;

/** One question of the person's own, a habit or a field: its chart, its counts and what goes along with it. */
export function OwnPage({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { id } = useParams();
  const h = settings.habits.find((x) => x.id === id);
  // Keyed: from one question to another the page starts anew.
  return h ? <Own key={h.id} h={h} days={days} settings={settings} /> : <Navigate to="/more" replace />;
}

function Own({ h, days, settings }: { h: Habit; days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const nav = useNavigate(), state = useLocation().state as { back?: string } | null;
  const [st, setSt] = useState<PeriodState>(initialPeriod);
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const loc = lang === "uk" ? "uk-UA" : "en-GB", today = iso(new Date());
  const first = useMemo(() => Object.keys(days).sort()[0], [days]);
  const p = period(st.span, st.offset, { first, ...st.custom });
  const kind = kindOf(h), m = h.measure, icon = isHabit(h) ? "habits" as const : "own" as const, hue = HUES[icon];

  const v = ownSeries(h, days, p.dates), xs = present(v);
  const answered = p.dates.filter((d) => { const x = markOf(days[d], h.id); return x && x.status !== "rest"; });
  const drawn = kind !== "pick" && kind !== "words";
  const say = (x: number, unit = true) => ownNumber(h, x, t, lang, unit);

  const onPeriod = (s: PeriodState) => { setSt(s); setPicked(null); };
  const fromHome = state?.back === "/";
  const back = (e: MouseEvent) => {
    if (!fromHome || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    morph(document.querySelector<HTMLElement>(".mmain"), () => nav(-1), `.tile[data-tile="${CSS.escape(h.id)}"]`);
  };

  // The mean of the period beside the one before it.
  const head = mean(xs), before = drawn ? mean(present(ownSeries(h, days, p.prev))) : null;
  const versus = (() => {
    if (head == null || before == null) return null;
    if (kind === "time") {
      const d = Math.round(head - before);
      return Math.abs(d) < 5 ? t("an.same") : t(d > 0 ? "own.later" : "own.earlier", { n: Math.abs(d) });
    }
    if (kind === "share") { const d = Math.round((head - before) * 100); return d ? `${d > 0 ? "+" : "−"}${Math.abs(d)}%` : t("an.same"); }
    const pct = change(head, before);
    return pct == null ? null : Math.abs(pct) < 0.5 ? t("an.same") : `${pct > 0 ? "+" : "−"}${fmt(Math.abs(pct), lang, 0)}%`;
  })();

  // —— Chart. Times are drawn in hours, done-or-not in percent, so the axis has round values. ——
  const by = kind === "time" ? 1 / 60 : kind === "share" ? 100 : 1;
  const g: Grouping = p.dates.length <= 35 ? "day" : p.dates.length <= 200 ? "week" : "month";
  const buckets = drawn ? group(p.dates, v.map((x) => (x == null ? null : x * by)), g, "mean") : [];
  const notes = useChartNotes(days, settings, p.dates, buckets, g);
  const name = (b: Bucket) => (g === "day" ? parseIso(b.start).toLocaleDateString(loc, { day: "numeric", month: "short" }) : g === "week" ? `${ddmm(b.start)}–${ddmm(b.end)}` : monthName(b.start, lang));
  const tick = (b: Bucket) => (g === "day" ? b.start.slice(8).replace(/^0/, "") : g === "week" ? ddmm(b.start) : parseIso(b.start).toLocaleDateString(loc, { month: "short" }));
  const told = (b: Bucket) => (b.v == null ? "—" : say(b.v / by));

  // —— Counts ——
  const tiles: { label: string; value: string; sub?: string; tone?: "good" | "bad" }[] = [];
  const everyDay = useMemo(() => Object.keys(days).filter((d) => d <= today).sort(), [days, today]);
  const since = p.dates.filter((d) => !h.activeFrom || d >= h.activeFrom).length || p.dates.length;
  tiles.push({ label: t("own.t.answers"), value: `${answered.length}`, sub: t("own.t.ofDays", { n: Math.max(since, answered.length) }) });
  const at = (x: number) => { const i = v.indexOf(x); return i < 0 ? undefined : parseIso(p.dates[i]).toLocaleDateString(loc, { day: "numeric", month: "short" }); };
  if (xs.length) {
    const hi = Math.max(...xs), lo = Math.min(...xs);
    if (kind === "share") tiles.push({ label: t(m ? "own.t.yes" : "own.t.done"), value: String(sum(xs)), sub: t("own.t.ofAnswers", { n: xs.length }) });
    if (kind === "number" && m?.type !== "scale") tiles.push({ label: t("an.t.total"), value: say(sum(xs)) });
    if (kind === "time") tiles.push({ label: t("own.t.earliest"), value: say(lo), sub: at(lo) }, { label: t("own.t.latest"), value: say(hi), sub: at(hi) });
    if (kind === "span") tiles.push({ label: t("own.t.shortest"), value: say(lo), sub: at(lo) }, { label: t("own.t.longest"), value: say(hi), sub: at(hi) });
    if (kind === "number") tiles.push({ label: t("own.t.most"), value: say(hi), sub: at(hi) });
    if (kind === "number" && m?.target) {
      const met = xs.filter((x) => meets(h, x)).length;
      tiles.push({ label: t(m.atMost ? "own.t.within" : "an.t.goalDays", { g: fmt(m.target, lang, m.target % 1 ? 1 : 0) }), value: `${met} / ${xs.length}`, sub: `${Math.round((met / xs.length) * 100)}%`, tone: met / xs.length >= 0.7 ? "good" : undefined });
    }
    if (kind === "share" || (kind === "number" && m?.target)) {
      const s = streaks(everyDay, ownSeries(h, days, everyDay), (x) => (kind === "share" ? x === 1 : meets(h, x)));
      tiles.push({ label: t(kind === "share" && isPlain(h) ? "own.t.yesRow" : "own.t.streak"), value: t("an.t.days", { n: s.current }), sub: t("an.t.longest", { n: s.longest.length }) });
    }
  }

  const options = kind === "pick" ? optionCounts(h, days, p.dates) : [];
  const list = [...answered].reverse();

  return (
    <>
      <header className="page-head">
        <Link className="back" to={fromHome ? "/" : "/more"} onClick={back}>{t(fromHome ? "an.back" : "an.backMore")}</Link>
        <div className="head-line mhead" data-c={icon}><span className="card-ic"><Art name={artOf(h)} /></span><h1>{h.title}</h1></div>
      </header>
      <PeriodBar st={st} p={p} onChange={onPeriod} />
      <section className="block mmain" data-c={icon}>
        {!answered.length ? <p className="empty">{t("an.noData")}</p> : drawn && head != null ? (
          <>
            <div className="mbig">
              <b>{say(head)}</b>
              <span>{t(kind === "share" ? "own.h.share" : "own.h.mean")}</span>
              {versus && <em className="same">{versus} {t("an.vsPrev")}</em>}
            </div>
            <MetricChart buckets={buckets} kind={kind === "time" ? "line" : "bar"} goal={kind === "number" ? m?.target ?? null : null} notes={notes} hue={hue} label={(b) => `${name(b)}: ${told(b)}`} tick={tick}
              picked={picked} onPick={setPicked} zeroBase={kind !== "time"} minSpan={kind === "time" ? 2 : undefined}
              axisText={kind === "time" ? (x) => ownNumber(h, x * 60, t, lang) : kind === "span" ? (x) => ownNumber(h, x, t, lang, false) : kind === "share" ? (x) => `${x}%` : undefined}
              pop={(b) => (
                <>
                  <span>{name(b)}</span>
                  <b>{b.v == null ? t("an.noDay") : g === "day" ? answerText(h, markOf(days[b.start], h.id)!, t, lang) : told(b)}</b>
                  {g === "day" && dayMarks(days, settings, b.start, t) && <small>{dayMarks(days, settings, b.start, t)}</small>}
                  {g === "day" ? <button type="button" className="compact primary" onClick={() => nav(`/log?date=${b.start}`)}>{t("an.open.day")}</button>
                    : <button type="button" className="compact primary" onClick={() => onPeriod({ span: "custom", offset: 0, custom: { from: b.start, to: b.end } })}>{t(g === "month" ? "own.openMonth" : "an.open.week")}</button>}
                </>
              )} />
          </>
        ) : kind === "pick" ? (
          <ul className="opt-bars">
            {options.map((o) => (
              <li key={o.option}>
                <span>{o.option}</span><b>{t("an.t.days", { n: o.dates.length })}</b>
                <i aria-hidden="true"><u style={{ width: `${(o.dates.length / Math.max(1, options[0].dates.length)) * 100}%` }} /></i>
              </li>
            ))}
          </ul>
        ) : <p className="status" style={{ margin: 0 }}>{t("own.wordsBelow")}</p>}
      </section>

      <section className="mtiles">{tiles.map((x) => <Tile key={x.label} {...x} />)}</section>
      {drawn && kind !== "time" && <WeekdayBars dates={p.dates} v={v} say={(x) => say(x, false)} up={kind === "share" ? (isPlain(h) ? null : true) : m?.target ? !m.atMost : null} zero hue={hue} />}
      <Links h={h} v={v} dates={p.dates} days={days} settings={settings} />

      {list.length > 0 && (
        <Sec title={t("own.list")} c={icon}>
          {(all ? list : list.slice(0, LISTED)).map((d) => (
            <Link key={d} className="mrow own-row" to={`/log?date=${d}`}><span>{parseIso(d).toLocaleDateString(loc, { weekday: "short", day: "numeric", month: "short" })}</span><b>{answerText(h, markOf(days[d], h.id)!, t, lang)}</b></Link>
          ))}
          {!all && list.length > LISTED && <button type="button" className="link" onClick={() => setAll(true)}>{t("own.listAll", { n: list.length })}</button>}
        </Sec>
      )}
      <Link className="link" to={isHabit(h) ? "/settings/habits" : "/settings/layout"}>{t("own.toSettings")} →</Link>
    </>
  );
}

/** What goes along with this question: only links that hold on these days get a row, the rest one line. */
function Links({ h, v, dates, days, settings }: { h: Habit; v: Vals; dates: string[]; days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const kind = kindOf(h);
  if (kind === "words") return null;
  const b: Bag = bag(), rows: { key: string; weight: number; row: ReactNode }[] = [];
  const nameOf = (m: MetricId, lag: number) => t(`more.m.${m}` as MessageKey).toLowerCase() + (lag ? ` ${t("more.nextDay")}` : "");

  /** More of this, more or less of the other. What has no answer yet is listed without this question's own name: it is the title of the page. */
  const along = (title: string, short: string, other: Vals) => {
    const r = spearman(v, other);
    if (!r) { b.few.push(short); return; }
    const s = linkStrength(r.rho);
    if (r.t < FAR || s === "none") { b.none.push(short); return; }
    const key: MessageKey = kind === "time" ? (r.rho > 0 ? "own.l.laterMore" : "own.l.laterLess") : r.rho > 0 ? "own.l.moreMore" : "own.l.moreLess";
    rows.push({ key: title, weight: Math.abs(r.rho), row: <Row key={title} label={title} value={`${t(`more.str.${s}` as MessageKey)}: ${t(key)}`} sub={t("more.linkSub", { n: r.n })} /> });
  };
  /** Days with it beside days without it. */
  const apart = (title: string, short: string, m: MetricId, on: (i: number) => boolean | null, other: Vals) => {
    const a: number[] = [], c: number[] = [];
    other.forEach((x, i) => { const y = x == null ? null : on(i); if (y != null) (y ? a : c).push(x!); });
    const r = diffMeans(a, c), { by, dec, unit } = TOLD[m] ?? { by: 1, dec: 1, unit: null };
    if (!r) { b.few.push(short); return; }
    if (r.t < FAR) { b.none.push(short); return; }
    const f = (x: number) => (dec ? fmt(x * by, lang, dec) : fmtInt(x * by, lang)), u = unit ? ` ${t(unit)}` : "";
    rows.push({ key: title, weight: Math.abs(r.diff) / (Math.abs(mean(c)!) || 1), row: <Row key={title} label={title} value={t(r.diff > 0 ? "more.l.heavier" : "more.l.lighter", { v: f(Math.abs(r.diff)) + u })} sub={t("more.diffSub", { lo: f(r.lo), hi: f(r.hi), unit: u.trim() })} /> });
  };

  for (const [m, lag] of LINKED) {
    // Every option is one more comparison, and among many some look like a link by chance: fewer measures here.
    if (kind === "pick" && (m === "steps" || m === "pulse")) continue;
    const other = laterOf(days, dates, m, lag);
    if (kind === "share") apart(`${h.title} → ${nameOf(m, lag)}`, nameOf(m, lag), m, (i) => (v[i] == null ? null : v[i] === 1), other);
    else if (kind === "pick") for (const o of optionCounts(h, days, dates).slice(0, OPTIONS_LINKED)) { const on = new Set(o.dates); if (on.size) apart(`«${o.option}» → ${nameOf(m, lag)}`, `«${o.option}» → ${nameOf(m, lag)}`, m, (i) => (v[i] == null ? null : on.has(dates[i])), other); }
    else along(`${h.title} → ${nameOf(m, lag)}`, nameOf(m, lag), other);
  }
  if (kind !== "pick") for (const o of settings.habits) if (o.id !== h.id && !o.gone && !["pick", "words"].includes(kindOf(o))) { const other = ownSeries(o, days, dates); if (present(other).length) along(`${h.title} ↔ ${o.title}`, `«${o.title}»`, other); }

  return (
    <Sec title={t("more.links")} c="table" help={`${t("more.linksHelp")} ${t("own.linksHelp")}`}>
      {rows.sort((x, y) => y.weight - x.weight).map((x) => x.row)}
      <Quiet b={b} />
    </Sec>
  );
}
