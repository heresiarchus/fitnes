import { useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useHour, useToday } from "../clock";
import { useItems } from "../db";
import { type TFn, useI18n } from "../i18n";
import { andList, countWord } from "../i18n/plural";
import { parseIso } from "../lib/date";
import { dayAnswers } from "../lib/layout";
import { getDraft } from "../lib/draft";
import { type DueItem, dueName, eveningDay, yesterdayGaps, YESTERDAY_UNTIL } from "../lib/due";
import { getSnooze, setSnooze } from "../lib/snooze";
import type { DaysMap, Lang, Settings } from "../lib/types";
import { Art } from "./Art";
import { Sheet } from "./Sheet";

/** Which date was already asked about by the window, and for which the reminder was waved away. */
const ASKED = "fitnes.yesterdayAsked", HIDDEN = "fitnes.yesterdayHidden";
const CHANGED = "fitnes:yesterday";
const read = (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } };
function write(k: string, v: string) {
  try { localStorage.setItem(k, v); } catch { /* private mode: asked again next time */ }
  window.dispatchEvent(new Event(CHANGED));
}
const subscribe = (on: () => void) => {
  window.addEventListener(CHANGED, on);
  window.addEventListener("fitnes:snooze", on);
  return () => { window.removeEventListener(CHANGED, on); window.removeEventListener("fitnes:snooze", on); };
};
const useMark = (k: string) => useSyncExternalStore(subscribe, () => read(k));

/** "вага", "оцінка дня", "щоденник": the unanswered things by name. */
const missingNames = (items: DueItem[], t: TFn, date?: string) => items.map((m) => (m.kind === "habit" ? `«${m.habit.title}»`
  : m.id === "diary" && date && getDraft(date) ? t("day.left.diaryDraft") : dueName(m, t)));
/** "Два питання без відповіді: вага і щоденник." */
export const leftText = (items: DueItem[], t: TFn, lang: Lang, date?: string) =>
  t("yd.left", { count: countWord(items.length, lang), n: items.length, list: andList(missingNames(items, t, date), lang) });
export const longDay = (d: string, lang: Lang) => parseIso(d).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { day: "numeric", month: "long" });

function useGaps(days: DaysMap, settings: Settings) {
  useToday(); // redraw at midnight
  const diary = useItems("diary");
  const gap = yesterdayGaps(settings, days, new Date(), diary && new Set(diary.map((d) => d.date)));
  if (!gap) return null;
  // How much is written down is said first: a missing answer must not look like a lost day.
  return { ...gap, ...dayAnswers(settings, gap.date, days[gap.date], !!diary?.some((d) => d.date === gap.date)) };
}

/**
 * After midnight the app is about a new day, and the evening before is easily left half filled.
 * This window opens by itself, once per day, on the home screen and on the new day's form,
 * and leads straight to yesterday. Later a slim line keeps the offer (see useYesterdayCard).
 */
export function YesterdaySheet({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const loc = useLocation();
  const hour = useHour();
  const asked = useMark(ASKED);
  const snooze = useSyncExternalStore(subscribe, getSnooze);
  const gap = useGaps(days, settings);
  const here = loc.pathname === "/" || (loc.pathname === "/log" && !new URLSearchParams(loc.search).get("date"));
  if (!gap || !here || !settings.reminders.evening.on || hour >= YESTERDAY_UNTIL || asked === gap.date || snooze > Date.now()) return null;
  // The evening check is still running: "not now" also puts its next reminders off.
  const later = () => {
    if (eveningDay(settings, days, new Date()) === gap.date) setSnooze(Date.now() + 30 * 60 * 1000);
    write(ASKED, gap.date);
  };
  return (
    <Sheet title={t("yd.title")} sub={longDay(gap.date, lang)} icon={<Art name="evening" />} onClose={later}>
      <p className="yd-left">{leftText(gap.items, t, lang, gap.date)}</p>
      <button type="button" className="primary" onClick={() => { write(ASKED, gap.date); navigate(`/log?date=${gap.date}`, { replace: true }); }}>{t("yd.fill")}</button>
      <button type="button" onClick={later}>{t("yd.later")}</button>
      <p className="status" style={{ margin: 0 }}>{t("yd.hint")}</p>
    </Sheet>
  );
}

/** A line about the unfinished yesterday, or null: once it is complete, or waved away for that day. */
export function useYesterdayCard(days: DaysMap, settings: Settings) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const hidden = useMark(HIDDEN);
  const gap = useGaps(days, settings);
  if (!gap || hidden === gap.date) return null;
  return (
    <section className="yd-card" aria-label={t("yd.title")}>
      <button type="button" className="yd-go" onClick={() => navigate(`/log?date=${gap.date}`)}>
        <span className="card-ic"><Art name="evening" /></span>
        <span><b>{t("yd.title")}</b><small>{leftText(gap.items, t, lang, gap.date)}</small></span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="yd-x" aria-label={t("yd.hide")} onClick={() => write(HIDDEN, gap.date)}>✕</button>
    </section>
  );
}
/** The same as a part of a page. */
export const YesterdayCard = ({ days, settings }: { days: DaysMap; settings: Settings }) => useYesterdayCard(days, settings);
