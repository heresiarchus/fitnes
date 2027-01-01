import { db, getSettings, getSheetsConfig, localChanges, setSheetsConfig } from "../db";
import { forTable } from "../lib/layout";
import { buildSheets, sheetsHash } from "../lib/sheets";

export type SheetsResult = "ok" | "sent" | "off" | "offline" | "error";

let running: Promise<SheetsResult> | null = null;

/** Even unchanged tables are written again after this long, in case the sheet itself was edited. */
const RESEND_MS = 24 * 3600 * 1000;

/**
 * Sends all tables to the user's Google Sheet through their Apps Script address. Automatic
 * sends skip content the sheet already confirmed; `force` (the button) always writes.
 * "ok" means the script confirmed the write; "sent" means the request went out
 * but the browser could not read the answer.
 */
export async function sendSheets(force = false): Promise<SheetsResult> {
  // The button waits for a send already on its way, then writes once more itself.
  if (running && force) await running;
  running ??= run(force).finally(() => { running = null; });
  return running;
}

async function run(force: boolean): Promise<SheetsResult> {
  const cfg = await getSheetsConfig();
  if (!cfg?.url) return "off";
  if (!navigator.onLine) return "offline";
  const settings = await getSettings(), seen = forTable(settings, await db.days.toArray(), await db.items.toArray());
  const payload = buildSheets(seen.days, seen.items, seen.habits, new Date(), settings.goals);
  const hash = sheetsHash(payload);
  if (!force && !cfg.lastError && cfg.lastHash === hash && cfg.lastSentAt && Date.now() - Date.parse(cfg.lastSentAt) < RESEND_MS) return "ok";
  // text/plain keeps this a "simple" request, which Apps Script accepts without a preflight.
  const init: RequestInit = { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), redirect: "follow" };
  let result: SheetsResult;
  let error: string | undefined;
  try {
    const res = await fetch(cfg.url, init);
    const text = await res.text();
    let ok = false;
    try { const j = JSON.parse(text) as { ok?: boolean; error?: string }; ok = !!j.ok; error = j.error; } catch { error = "unexpected answer"; }
    result = ok ? "ok" : "error";
  } catch {
    try {
      // Some browsers refuse to expose the redirected answer; send blind instead.
      await fetch(cfg.url, { ...init, mode: "no-cors" });
      result = "sent";
    } catch (e) {
      result = "error";
      error = (e as Error).message;
    }
  }
  const cur = await getSheetsConfig();
  if (cur?.url === cfg.url) {
    await setSheetsConfig(result === "error" ? { ...cur, lastError: error ?? "error" } : { url: cur.url, updatedAt: cur.updatedAt, lastSentAt: new Date().toISOString(), ...(result === "ok" ? { lastHash: hash } : {}) }, true);
  }
  return result;
}

/** Whether the last send is old enough for another one, or failed. */
export async function sheetsDue(ms: number): Promise<boolean> {
  const cfg = await getSheetsConfig();
  return !cfg?.lastSentAt || !!cfg.lastError || Date.now() - Date.parse(cfg.lastSentAt) >= ms;
}

let timer: ReturnType<typeof setTimeout> | undefined;

/** Sends on start, a few seconds after each edit, and when the app comes back online. */
export function startAutoSheets() {
  void sendSheets();
  localChanges.addEventListener("change", () => { clearTimeout(timer); timer = setTimeout(() => void sendSheets(), 5000); });
  window.addEventListener("online", () => void sendSheets());
}

export interface Question { id: string; date: string; question: string }

/** Questions Claude wrote into the sheet's «Питання» tab that have no answer yet. */
export async function fetchQuestions(): Promise<Question[] | null> {
  const cfg = await getSheetsConfig();
  if (!cfg?.url || !navigator.onLine) return null;
  try {
    const res = await fetch(cfg.url + "?action=questions", { redirect: "follow", cache: "no-store" });
    const j = (await res.json()) as { ok?: boolean; questions?: Question[] };
    return j.ok && Array.isArray(j.questions) ? j.questions : null;
  } catch {
    return null;
  }
}

export async function sendAnswer(id: string, answer: string): Promise<boolean> {
  const cfg = await getSheetsConfig();
  if (!cfg?.url) return false;
  const body = JSON.stringify({ format: "fitnes-answers", answers: [{ id, answer }] });
  try {
    const res = await fetch(cfg.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body, redirect: "follow" });
    return !!((await res.json()) as { ok?: boolean }).ok;
  } catch {
    try { await fetch(cfg.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body, mode: "no-cors" }); return true; } catch { return false; }
  }
}
