import { cloudState, cloudSync } from "./cloud/sync";
import { db, getHealthState, getSettings, liveDays, runMigrations } from "./db";
import { pullHealth, QUOTA } from "./health";
import { loadLang, makeT } from "./i18n";
import { syncEvening, updateWidget } from "./native";
import { sendSheets, sheetsDue } from "./sync/sheets";

/** How each part of a round went: done, not set up, nothing to do yet, or why not. */
export interface RefreshResult {
  health?: "ok" | "off" | "quota" | "error";
  account?: "ok" | "off" | "error";
  table?: "ok" | "off" | "later" | "error";
  error?: string;
}

/** The table is written whole each time, so a round in the background doesn't send it more often than this. */
const TABLE_MS = 55 * 60 * 1000;

/** The widget and the evening reminders, as the records stand now. */
async function show() {
  const [settings, list] = await Promise.all([getSettings(), liveDays()]);
  await loadLang(settings.lang);
  const t = makeT(settings.lang), days = Object.fromEntries(list.map((d) => [d.date, d]));
  const diary = new Set((await db.items.where("kind").equals("diary").toArray()).filter((i) => !i.deleted).map((i) => (i as { date: string }).date));
  await updateWidget(days, t, settings.lang, settings, diary);
  await syncEvening(settings, days, t, diary);
}

/**
 * One round without the app on the screen: the watch, then the widget at once, then the account
 * (what was written on the computer comes here), the widget again and the table. Each part
 * stands alone: no network must not keep new steps from the widget.
 */
export async function refreshAll(): Promise<RefreshResult> {
  const out: RefreshResult = {}, errors: string[] = [];
  const part = async (f: () => Promise<void>) => { try { await f(); } catch (e) { errors.push((e as Error)?.message || "error"); } };
  await runMigrations();
  await part(async () => {
    const before = (await getHealthState())?.lastReadAt;
    await pullHealth();
    const st = await getHealthState();
    out.health = !st?.on ? "off" : st.lastReadAt !== before ? "ok" : st.lastError === QUOTA ? "quota" : "error";
    if (out.health === "error" && st?.lastError) errors.push(st.lastError);
  });
  await part(show);
  await part(async () => {
    await cloudSync();
    const s = cloudState();
    out.account = s.state === "idle" ? "ok" : s.state === "error" || !navigator.onLine ? "error" : "off";
    if (s.error) errors.push(s.error);
  });
  if (out.account === "ok") await part(show);
  await part(async () => {
    if (!(await sheetsDue(TABLE_MS))) { out.table = "later"; return; }
    const r = await sendSheets();
    out.table = r === "sent" ? "ok" : r === "offline" ? "error" : r;
  });
  if (errors.length) out.error = [...new Set(errors)].join("; ").slice(0, 200);
  return out;
}
