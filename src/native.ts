import { App as CapApp } from "@capacitor/app";
import { db, getHealthState, getSettings, liveDays } from "./db";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import type { MessageKey, TFn } from "./i18n";
import { andList } from "./i18n/plural";
import { GOAL_DEFS, goalProgress } from "./lib/goals";
import { addDays, iso, parseIso } from "./lib/date";
import { fmt, fmtInt } from "./lib/format";
import { dueName, eveningDay, eveningMissing } from "./lib/due";
import { habitField } from "./lib/layout";
import { EVENING_ID, EVENINGS_AHEAD, PING_ID, pingIsOver, type PlannedReminder, planPings, planReminders, styleOf } from "./lib/reminders";
import { getSnooze, setSnooze } from "./lib/snooze";
import type { DaysMap, Lang, ReminderStyle, Settings, UsageItem } from "./lib/types";
import { fromWatch } from "./lib/types";
import { usageSpan } from "./lib/usage";
import { widgetData } from "./lib/widget";
import type { RefreshResult } from "./refresh";
import { tally } from "./usage";

/** True inside the Android app; false in a browser or installed web app. */
export const isNative = Capacitor.isNativePlatform();

export const APK_URL = "https://github.com/heresiarchus/fitnes/releases/latest/download/fitnes.apk";

export const WIDGET_SIZES = ["2x1", "2x2", "3x2", "4x2", "4x3"] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];
export interface WidgetInfo {
  /** The home screen lets an app put a widget there itself (the person confirms). */
  canPin: boolean;
  placed: Record<WidgetSize, number>;
  /**
   * What the phone does without the app: reads steps (`at` is the last time, in ms) and, in newer
   * shells (`full`), brings everything up to date; `runs` are the latest rounds, newest first.
   */
  background: { supported: boolean; allowed: boolean; on: boolean; at?: number; full?: boolean; runs?: BackgroundRun[] };
}
export interface BackgroundRun extends RefreshResult {
  at: number; ms: number;
  /** By the clock, by a tap on the widget, or from the settings. */
  how: "auto" | "widget" | "app";
  /** The page did its round, was too slow, had no network, or the saved copy of the site is older than this. */
  page: "ok" | "slow" | "offline" | "old" | "error";
}
interface WidgetPlugin {
  update(data: Record<string, string>): Promise<void>;
  openApp(o: { package: string }): Promise<void>;
  /** From here on: only with hasShell(). */
  info(): Promise<WidgetInfo>;
  pin(o: { size: WidgetSize }): Promise<{ asked: boolean }>;
  background(o: { on: boolean }): Promise<WidgetInfo>;
  /** Only with background.full. */
  refresh(): Promise<void>;
}
const Widget = registerPlugin<WidgetPlugin>("FitnesWidget");
/** Opens Samsung Health (newer shells only); false when it can't. */
export async function openSamsungHealth(): Promise<boolean> {
  if (!isNative) return false;
  try { await Widget.openApp({ package: "com.sec.android.app.shealth" }); return true; } catch { return false; }
}

export const widgetInfo = () => Widget.info();
export const pinWidget = (size: WidgetSize) => Widget.pin({ size }).then((r) => r.asked);
export const widgetBackground = (on: boolean) => Widget.background({ on });
/** One round without the page on the screen, right now. */
export const backgroundNow = () => Widget.refresh();

/** Pushes the day to the home-screen widget: `json` for its present form, the rest for older shells (three goals). */
export async function updateWidget(days: DaysMap, t: TFn, lang: Lang, settings?: Settings, diary?: ReadonlySet<string>) {
  if (!isNative || !settings) return;
  const now = new Date(), today = iso(now);
  const none = t("today.none");
  // The time on the widget is when the watch was last read here today, not when the app last wrote.
  let at = now.getTime();
  if (fromWatch(settings, "steps")) {
    const read = (await getHealthState())?.lastReadAt;
    at = read && iso(new Date(read)) === today ? Date.parse(read) : 0;
  }
  const data: Record<string, string> = { json: JSON.stringify(widgetData(days, settings, t, lang, now, at, diary)), date: today, title: t("goals.today"), empty: none, action: t("widget.action") };
  goalProgress(settings, days[today]).slice(0, 3).forEach((g, i) => {
    const def = GOAL_DEFS.find((d) => d.metric === g.metric)!;
    const f = (v: number) => (def.step < 1 ? fmt(v, lang) : fmtInt(v, lang));
    data[`g${i + 1}Label`] = t(`goal.${g.metric}` as MessageKey);
    data[`g${i + 1}Value`] = `${g.value == null ? none : f(g.value)} / ${f(g.target)}${def.unit ? " " + t(def.unit) : ""}`;
    data[`g${i + 1}Pct`] = String(g.pct);
  });
  for (let i = goalProgress(settings, days[today]).slice(0, 3).length; i < 3; i++) data[`g${i + 1}Label`] = "";
  try {
    await Widget.update(data);
  } catch {
    // The widget is optional; never let it break the app.
  }
}

/** What the phone allows for each way of reminding. */
export interface ReminderPerms { notifications: boolean; overlay: boolean; fullScreen: boolean; exact: boolean }
interface RemindersPlugin {
  schedule(o: { items: { id: number; at: number; title: string; body: string; style: string; sound: string }[] }): Promise<void>;
  test(o: { seconds: number; title: string; body: string; style: string; sound: string }): Promise<void>;
  playSound(o: { sound: string }): Promise<void>;
  pickSound(o: { current?: string }): Promise<{ sound?: string; title?: string }>;
  clearShown(): Promise<void>;
  permissions(): Promise<ReminderPerms>;
  openSettings(o: { which: keyof ReminderPerms }): Promise<void>;
  dueClosed(): Promise<void>;
}
const Reminders = registerPlugin<RemindersPlugin>("FitnesReminders");
/** The installed Android app has the reminder module (full screen, banners). Older shells don't. */
export const nativeReminders = () => isNative && Capacitor.isPluginAvailable("FitnesReminders");
export const reminderPerms = () => Reminders.permissions();
export const openReminderSettings = (which: keyof ReminderPerms) => Reminders.openSettings({ which });
export const reminderDueClosed = () => { if (nativeReminders()) void Reminders.dueClosed().catch(() => {}); };
export const DEFAULT_SOUND = "raw:fitnes_chime";
export function testReminder(style: ReminderStyle, sound: string | undefined, t: TFn) {
  return Reminders.test({ seconds: 5, title: t("remind.test.title"), body: t("remind.test.body"), style: styleOf(style, 2), sound: sound ?? DEFAULT_SOUND });
}
/** Plays a reminder sound now (the phone app plays it as a notification sound). */
export const playReminderSound = (sound: string) => Reminders.playSound({ sound });
export const pickReminderSound = (current?: string) => Reminders.pickSound({ current });

export async function notificationsAllowed(): Promise<boolean> {
  if (!isNative) return false;
  return (await LocalNotifications.checkPermissions()).display === "granted";
}

export async function askNotifications(): Promise<boolean> {
  if (!isNative) return false;
  return (await LocalNotifications.requestPermissions()).display === "granted";
}

/** The plan the phone holds now, to leave its alarms alone while nothing about them changes. */
let planned = "";

/**
 * Replaces all scheduled reminders with the plan for the next two weeks, so they keep coming even
 * when the app isn't opened for days. Checked on every start and save: today's reminder
 * disappears once the thing it asks for has been logged.
 */
export function syncReminders(settings: Settings, days: DaysMap, t: TFn, diary?: ReadonlySet<string>): Promise<void> {
  if (!isNative) return Promise.resolve();
  // One at a time: two saves in a row must not mix their plans.
  return (syncing = syncing.then(() => replan(settings, days, t, diary)));
}
let syncing: Promise<void> = Promise.resolve();

/** The evening still to be asked about, and whether it has everything. */
function eveningNow(settings: Settings, days: DaysMap, diary?: ReadonlySet<string>): boolean {
  const evening = eveningDay(settings, days, new Date()) ?? iso(new Date());
  return eveningMissing(settings, days[evening], evening, diary).length === 0;
}

/** The text names what the evening still lacks, as of planning time. */
function eveningText(p: PlannedReminder, settings: Settings, days: DaysMap, t: TFn, diary?: ReadonlySet<string>) {
  const names = eveningMissing(settings, days[p.date], p.date, diary).map((m) => dueName(m, t));
  return { title: t("remind.missing.title"), body: names.length ? t("remind.missing.body", { list: andList(names, settings.lang) }) : t("remind.missing.generic") };
}

/** Hands the evenings over to the phone's own reminder module. */
function armEvenings(plan: PlannedReminder[], settings: Settings, days: DaysMap, t: TFn, diary?: ReadonlySet<string>): Promise<void> {
  const { style, sound = DEFAULT_SOUND } = settings.reminders.evening, snooze = getSnooze();
  return Reminders.schedule({
    items: plan.filter((p) => p.kind === "evening" && p.at.getTime() >= snooze)
      .map((p) => ({ id: p.id, at: p.at.getTime(), ...eveningText(p, settings, days, t, diary), style: styleOf(style, p.rep ?? 0), sound })),
  });
}

/** Without the page on the screen: an evening filled in on another device asks for nothing here any more. */
export async function syncEvening(settings: Settings, days: DaysMap, t: TFn, diary: ReadonlySet<string>): Promise<void> {
  if (!nativeReminders()) return;
  if (eveningNow(settings, days, diary)) await Reminders.clearShown();
  await armEvenings(planReminders(settings, days, new Date(), EVENINGS_AHEAD, diary), settings, days, t, diary);
}

const USAGE_ID = 400;
/** The hundred days of counting are over: said once, at noon of the day after. Null when that isn't ahead. */
async function usageNotice(settings: Settings): Promise<Date | null> {
  if (settings.usage === "off") return null;
  const span = usageSpan((await db.items.where("kind").equals("usage").toArray()) as UsageItem[], iso(new Date()));
  if (!span) return null;
  const day = addDays(parseIso(span.till), 1), at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12);
  return at.getTime() > Date.now() ? at : null;
}

async function replan(settings: Settings, days: DaysMap, t: TFn, diary?: ReadonlySet<string>): Promise<void> {
  try {
    const done = eveningNow(settings, days, diary);
    const native = nativeReminders();
    // Clear delivered reminders that are no longer true (the data has been logged).
    const delivered = await LocalNotifications.getDeliveredNotifications();
    // Old habit reminders (1000–4999) are no longer used; evening ones go once the evening is complete
    // (or always, when the reminder module now shows them).
    const stale = delivered.notifications.filter((n) => (n.id >= PING_ID ? pingIsOver(n.id, settings, days, iso(new Date())) : (n.id >= EVENING_ID && (done || native)) || (n.id >= 1000 && n.id < EVENING_ID)));
    if (stale.length) await LocalNotifications.removeDeliveredNotifications({ notifications: stale });
    if (native && done) await Reminders.clearShown();
    const plan: PlannedReminder[] = planReminders(settings, days, new Date(), EVENINGS_AHEAD, diary);
    const pings = planPings(settings, days, new Date(), EVENINGS_AHEAD);
    const text = (p: PlannedReminder) => eveningText(p, settings, days, t, diary);
    const counted = await usageNotice(settings);
    const allowed = await notificationsAllowed();
    // Asked for an exact time without the right to it, the plugin opens Android's settings by itself, at every start.
    const exact = !native || (await Reminders.permissions()).exact;
    const key = JSON.stringify([allowed, exact, getSnooze(), settings.reminders.evening.style, settings.reminders.evening.sound, plan.map((p) => [p.id, p.at.getTime(), text(p)]), pings.map((p) => [p.id, p.at.getTime(), p.habit.title]), counted?.getTime(), settings.lang]);
    if (key === planned) return;
    planned = "";
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
    if (native) await armEvenings(plan, settings, days, t, diary);
    const local = plan.filter((p) => p.kind === "review" || !native);
    if (!allowed || !(local.length + pings.length || counted)) { planned = key; return; }
    await LocalNotifications.schedule({
      notifications: [...pings.map((p) => ({
        id: p.id, title: p.habit.title, body: t("own.pingBody"), isExactNotification: exact, schedule: { at: p.at, allowWhileIdle: true },
        extra: { route: `/log?date=${p.date}&at=${encodeURIComponent(habitField(p.habit))}` },
      })), ...(counted ? [{ id: USAGE_ID, title: t("use.notice"), body: t("use.noticeText"), isExactNotification: exact, schedule: { at: counted, allowWhileIdle: true }, extra: { route: "/settings/data" } }] : []), ...local.map((p) => {
        if (p.kind === "review") {
          return { id: p.id, title: t("remind.review.title"), body: t("remind.review.body"), isExactNotification: exact, schedule: { at: p.at, allowWhileIdle: true }, extra: { route: "/" } };
        }
        return {
          id: p.id, ...text(p),
          schedule: { at: p.at, allowWhileIdle: true },
          // Stays in the shade until the evening is complete; cleared by the app, not by a swipe.
          ongoing: true,
          autoCancel: false,
          extra: { route: `/log?date=${p.date}` },
        };
      })],
    });
    planned = key;
  } catch {
    // Reminders are best effort.
  }
}

/** The day an evening's record belongs to now: after midnight it may still be yesterday. */
async function evening(): Promise<string> {
  const [st, list] = await Promise.all([getSettings(), liveDays()]);
  return eveningDay(st, Object.fromEntries(list.map((d) => [d.date, d])), new Date()) ?? iso(new Date());
}

/** The app is in front again. Android says so itself; the page's own sign may come before the phone lets the app read. */
export function onAppActive(f: () => void) {
  if (isNative) void CapApp.addListener("appStateChange", (s) => { if (s.isActive) f(); });
}

/** Opens the right screen when the app is started from the widget, the icon's quick actions or a reminder. */
export function listenNativeOpens(go: (route: string) => void) {
  if (!isNative) return;
  void CapApp.addListener("appUrlOpen", (e) => {
    const way = /:\/\/(log|diary|weight|evening|due)\b/.exec(e.url)?.[1];
    if (way) tally(`w|${way}`);
    if (e.url.includes("://auth")) { void import("./cloud/client").then((m) => m.finishNativeLogin(e.url)); go("/settings/account"); return; }
    if (e.url.includes("://log")) go("/log");
    // The icon's quick actions. A weight that comes from the watch isn't typed: then its page opens.
    if (e.url.includes("://diary")) go("/diary?new=1");
    if (e.url.includes("://weight")) void getSettings().then((st) => go(fromWatch(st, "weight") ? "/more/weight" : "/log?at=weight"));
    if (e.url.includes("://evening")) void evening().then((d) => go(`/log?date=${d}&at=evening`));
    // An evening reminder was tapped or opened the app: go straight to filling in that evening's day.
    if (e.url.includes("://due")) { setSnooze(0); void evening().then((d) => go(`/log?date=${d}`)); }
  });
  void LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
    tally("w|notice");
    const route = (e.notification.extra as { route?: string } | undefined)?.route;
    go(route ?? "/log");
  });
}


/**
 * The Android shell itself changes rarely (widget, reminders, watch access).
 * Returns the newer shell version when one has been published, else null.
 */
export async function newerShell(): Promise<string | null> {
  if (!isNative) return null;
  try {
    const mine = (await CapApp.getInfo()).version;
    const res = await fetch("https://api.github.com/repos/heresiarchus/fitnes/releases/latest", { cache: "no-store" });
    if (!res.ok) return null;
    const latest = String(((await res.json()) as { tag_name?: string }).tag_name ?? "").replace(/^v/, "");
    return latest && isNewer(latest, mine) ? latest : null;
  } catch {
    return null;
  }
}

/** Compares dotted versions numerically: "0.2.10" is newer than "0.2.9". */
export function isNewer(a: string, b: string): boolean {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d !== 0) return d > 0;
  }
  return false;
}
