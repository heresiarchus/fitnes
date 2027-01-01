import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useToday } from "../clock";
import { Art } from "../components/Art";
import { Head } from "../components/Head";
import { useItems } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { parseIso } from "../lib/date";
import { fmt, fmtInt, monthName } from "../lib/format";
import { ENOUGH, type Found, goodDays, goodMonths, goodWords, portrait, shareOf, type Side } from "../lib/goodDay";
import { factorText, listText, topOf } from "../lib/goodText";
import type { DaysMap, Settings } from "../lib/types";
import { Row, Sec } from "./analytics/rows";

/** Entries of the diary shown at first, and added by each tap. */
const WORDS = 3;

/** How many of these days were good: a bar and the same in words. */
function Share({ label, side, on }: { label: string; side: Side; on?: boolean }) {
  const { t } = useI18n(), p = Math.round(shareOf(side) * 100);
  return (
    <div className={"gd-bar" + (on ? " on" : "")}>
      <span>{label}</span><i aria-hidden="true"><u style={{ width: `${p}%` }} /></i><b>{t("good.of", { p, good: side.good, n: side.n })}</b>
    </div>
  );
}

function Compared({ title, help, list }: { title: string; help?: string; list: Found[] }) {
  const { t, lang } = useI18n();
  if (!list.length) return null;
  return (
    <section className="block">
      <Head title={title} help={help} />
      <ul className="gd-list">
        {list.map((x) => (
          <li key={x.f.id}>
            <div className="gd-name"><b>{factorText(x.f, t, lang)}</b>{!x.sure && <small>{t("good.unsure")}</small>}</div>
            <Share label={t("good.with")} side={x.on} on /><Share label={t("good.without")} side={x.off} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Analytics → My good day: what the good days have in common, over everything ever written down. */
export function GoodDayPage({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n(), today = useToday();
  const diary = useItems("diary");
  const [shown, setShown] = useState(WORDS);
  const g = useMemo(() => goodDays(days, settings, diary ?? [], today), [days, settings, diary, today]);
  const words = useMemo(() => goodWords(diary ?? [], g.list), [diary, g]);
  const loc = lang === "uk" ? "uk-UA" : "en-GB", date = (d: string) => parseIso(d).toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" }).replace(/\s*р\.$/, "");
  const n = g.list.length, top = topOf(g.helps), months = goodMonths(g.list);
  const quiet = ([["good.byKind", g.byKind], ["good.none", g.none], ["good.few", g.few]] as const).filter(([, fs]) => fs.length);

  return (
    <>
      <header className="page-head">
        <Link className="back" to="/more">{t("an.backMore")}</Link>
        <div className="head-line mhead"><span className="card-ic"><Art name="sun" /></span><h1>{t("good.title")}</h1></div>
      </header>
      {!diary ? null : n < ENOUGH ? <p className="empty">{t("good.wait", { have: n, need: ENOUGH })}</p> : (
        <>
          <section className="block gd-top">
            <div className="mbig"><b>{Math.round((g.good / n) * 100)}%</b><span>{t("good.share", { good: g.good, n })}</span></div>
            <p className="gd-says">{top.fs.length ? t(top.sure ? "good.best" : "good.maybe", { list: listText(top.fs, t, lang) }) : t("good.nothing")}</p>
            <p className="status">{t(g.from === 5 ? "good.what5" : "good.what4")} {t("good.span", { date: date(g.list[0].date) })}{g.byDiary > 0 && ` ${t("good.byDiary", { n: g.byDiary })}`}</p>
          </section>
          <Compared title={t("good.helps")} help={t("good.help")} list={g.helps} />
          <Compared title={t("good.harms")} help={g.helps.length ? undefined : t("good.help")} list={g.harms} />
          {quiet.length > 0 && (
            <section className="block"><div className="mrows">
              {quiet.map(([k, fs]) => <div className="mrow quiet" key={k}><span>{t(k)}</span><small>{fs.map((f) => factorText(f, t, lang)).join(" · ")}</small></div>)}
            </div></section>
          )}
          <Portrait days={days} list={g.list} />
          {months.length > 1 && (
            <section className="block">
              <Head title={t("good.months")} />
              <div className="gd-list">{months.map(({ month, side }) => <Share key={month} label={monthName(month + "-01", lang).replace(/\s*\d{4}.*$/, "")} side={side} on />)}</div>
            </section>
          )}
          {words.length > 0 && (
            <section className="block">
              <Head title={t("good.words")} />
              {words.slice(0, shown).map((e) => (
                <Link key={e.id} className="dentry" to={`/?date=${e.date}`}>
                  <span className="score">{e.rating ?? "—"}</span><span className="dtext"><span className="dev">{e.event}</span><small>{date(e.date)}</small></span>
                </Link>
              ))}
              {words.length > shown && <button type="button" className="link" onClick={() => setShown(shown + WORDS * 2)}>{t("good.more")}</button>}
            </section>
          )}
        </>
      )}
    </>
  );
}

const TOLD: Record<string, (v: number, lang: "uk" | "en") => string> = { steps: (v, l) => fmtInt(v, l) };
/** Energy, sleep and steps of good days beside the others. */
function Portrait({ days, list }: { days: DaysMap; list: ReturnType<typeof goodDays>["list"] }) {
  const { t, lang } = useI18n(), rows = portrait(days, list);
  if (!rows.length) return null;
  const say = (m: string, v: number) => (TOLD[m] ?? ((x: number, l: "uk" | "en") => fmt(x, l)))(v, lang) + (m === "sleep" ? ` ${t("an.u.h")}` : "");
  return (
    <Sec title={t("good.portrait")}>
      {rows.map((r) => <Row key={r.m} label={t(`more.m.${r.m}` as MessageKey)} value={say(r.m, r.good)} sub={t("good.rest", { v: say(r.m, r.rest) })} />)}
    </Sec>
  );
}
