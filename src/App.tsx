import { lazy, Suspense, useEffect, useState } from "react";
import { Logo } from "./components/Brand";
import { Launch } from "./components/Launch";
import { applyLook } from "./look";
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AskHost } from "./components/Ask";
import { PwaPrompt } from "./components/PwaPrompt";
import { ScrollKeeper } from "./components/ScrollKeeper";
import { DueScreen } from "./components/DueScreen";
import { useDayPhase, useToday } from "./clock";
import { useDays, useHealthState, useItems, useSettings, useStoredSettings } from "./db";
import { I18nProvider, type MessageKey, useI18n } from "./i18n";
import { usagePage } from "./usage";
import { DayLog } from "./pages/DayLog";
import { Overview } from "./pages/Overview";

// Pages other than the home screen and the day form load on first visit (and are fetched
// in the background right after start), so the app starts faster on the phone.
const pages = {
  diary: () => import("./pages/DiaryPage"),
  calendar: () => import("./pages/CalendarPage"),
  reports: () => import("./pages/Reports"),
  settings: () => import("./pages/SettingsPage"),
  metric: () => import("./pages/MetricPage"),
  more: () => import("./pages/MorePage"),
  own: () => import("./pages/OwnPage"),
  good: () => import("./pages/GoodDayPage"),
};
const DiaryPage = lazy(() => pages.diary().then((m) => ({ default: m.DiaryPage })));
const CalendarPage = lazy(() => pages.calendar().then((m) => ({ default: m.CalendarPage })));
const Reports = lazy(() => pages.reports().then((m) => ({ default: m.Reports })));
const SettingsPage = lazy(() => pages.settings().then((m) => ({ default: m.SettingsPage })));
const MetricRedirect = lazy(() => pages.metric().then((m) => ({ default: m.MetricRedirect })));
const MorePage = lazy(() => pages.more().then((m) => ({ default: m.MorePage })));
const OwnPage = lazy(() => pages.own().then((m) => ({ default: m.OwnPage })));
const GoodDayPage = lazy(() => pages.good().then((m) => ({ default: m.GoodDayPage })));
const AreaPage = lazy(() => pages.more().then((m) => ({ default: m.AreaPage })));
const preload = () => Object.values(pages).forEach((load) => void load());
import { askNotifications, isNative, listenNativeOpens, syncReminders, updateWidget } from "./native";

const ICONS: Record<string, string> = {
  overview: "M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z",
  log: "M12 5v14M5 12h14",
  analytics: "M4 17l5-6 4 4 7-9M20 10V6h-4",
  diary: "M6 4h11a2 2 0 0 1 2 2v14H7.5A2.5 2.5 0 0 1 5 17.5V5a1 1 0 0 1 1-1zM5 17.5A2.5 2.5 0 0 1 7.5 15H19M9 8.5h6",
  settings: "M4 7h8M18 7h2M4 17h2M12 17h8M15 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM9 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
};

/** The day's record sits in the middle, under either thumb: it is what the app is opened for. */
const TABS = [
  { to: "/", key: "overview" },
  { to: "/diary", key: "diary" },
  { to: "/log", key: "log" },
  { to: "/more", key: "analytics" },
  { to: "/settings", key: "settings" },
];

function Shell({ ready }: { /** The settings are read. */ ready: boolean }) {
  const { t, lang } = useI18n();
  const days = useDays();
  const settings = useSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifOk, setNotifOk] = useState(false);
  const [snoozed, setSnoozed] = useState(0);
  const today = useToday();
  useEffect(() => {
    const on = () => setSnoozed((n) => n + 1);
    window.addEventListener("fitnes:snooze", on);
    return () => window.removeEventListener("fitnes:snooze", on);
  }, []);

  useEffect(() => {
    const idle = (window as Window & { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback;
    if (idle) idle(preload); else setTimeout(preload, 1500);
  }, []);

  useEffect(() => {
    listenNativeOpens((route) => navigate(route));
    // Ask once on first launch; the answer is remembered by Android.
    if (isNative) void askNotifications().then(setNotifOk);
  }, [navigate]);

  useEffect(() => { usagePage(location.pathname + location.search); }, [location.pathname, location.search]);

  // Dates with a diary entry: the evening check asks for one.
  const diaryItems = useItems("diary");
  const diaryKey = diaryItems ? [...new Set(diaryItems.map((d) => d.date))].sort().join(",") : null;

  // Read again with nothing new: the widget still says how fresh its numbers are.
  const readAt = useHealthState()?.lastReadAt;
  // Keep the widget and the reminder schedule in step with the data.
  useEffect(() => {
    if (!days || diaryKey == null) return;
    const diary = new Set(diaryKey ? diaryKey.split(",") : []);
    void updateWidget(days, t, lang, settings, diary);
    void syncReminders(settings, days, t, diary);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, diaryKey, readAt, settings.reminders, settings.habits, settings.layout, settings.modes, settings.modeFrom, settings.modeDay, settings.goals, settings.theme, settings.palette, settings.sources, settings.healthLinked, settings.usage, lang, notifOk, snoozed, today]);

  return (
    <>
      <ScrollKeeper />
      <main>
        {days === undefined ? (
          <p className="empty">…</p>
        ) : (
          <Suspense fallback={<p className="empty">…</p>}>
          <Routes>
            <Route path="/" element={<Overview days={days} settings={settings} />} />
            <Route path="/log" element={<DayLog days={days} settings={settings} />} />
            <Route path="/diary" element={<DiaryPage />} />
            <Route path="/history" element={<CalendarPage days={days} settings={settings} />} />
            <Route path="/reports" element={<Reports days={days} settings={settings} />} />
            <Route path="/settings" element={<SettingsPage days={days} settings={settings} />} />
            <Route path="/settings/:cat" element={<SettingsPage days={days} settings={settings} />} />
            <Route path="/m/:id" element={<MetricRedirect />} />
            <Route path="/more" element={<MorePage days={days} settings={settings} />} />
            <Route path="/more/own/:id" element={<OwnPage days={days} settings={settings} />} />
            <Route path="/more/good" element={<GoodDayPage days={days} settings={settings} />} />
            <Route path="/more/:area" element={<AreaPage days={days} settings={settings} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        )}
      </main>
      <nav className="tabbar no-print" aria-label="Main">
        <div className="side-brand" aria-hidden="true"><Logo size={36} /><b>Fitnes</b></div>
        {TABS.map((tab) => (
          <NavLink key={tab.key} to={tab.to} end={tab.to === "/"} className={({ isActive }) => (tab.key === "log" ? "add " : "") + (isActive || (tab.key === "analytics" && /^\/(m|more|history|reports)(\/|$)/.test(location.pathname)) ? "on" : "")}
            aria-label={t(`nav.${tab.key}` as MessageKey)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[tab.key]} /></svg>
            {/* On the phone "Settings" is too long for a fifth of the screen; the computer has room for it. */}
            {tab.key === "settings" ? <><span className="nav-s">{t("nav.more")}</span><span className="nav-l">{t("nav.settings")}</span></> : <span>{t(`nav.${tab.key}` as MessageKey)}</span>}
          </NavLink>
        ))}
      </nav>
      <PwaPrompt />
      {days && <DueScreen days={days} settings={settings} />}
      <AskHost />
      <Launch drawn={ready && days !== undefined} />
    </>
  );
}

export function App() {
  const { settings, ready } = useStoredSettings();
  const phase = useDayPhase();

  useEffect(() => {
    // Until the settings are read, the look remembered by index.html stays.
    if (!ready) return;
    const root = document.documentElement;
    root.lang = settings.lang;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => applyLook(settings.theme, settings.palette);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [ready, settings.lang, settings.theme, settings.palette, phase]);

  return (
    <I18nProvider lang={settings.lang}>
      <HashRouter>
        <Shell ready={ready} />
      </HashRouter>
    </I18nProvider>
  );
}
