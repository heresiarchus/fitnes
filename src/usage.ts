import { Capacitor } from "@capacitor/core";
import { db, getSettings } from "./db";
import { textsIn } from "./i18n";
import { iso } from "./lib/date";
import type { Lang, UsageItem } from "./lib/types";
import { added, keyOf, pageOf, type Texts, textsOf, usageSpan } from "./lib/usage";

/*
 * Counts how the app is used (names and rules in lib/usage.ts). One listener for the whole page, so
 * no button has to know about it; a count waits in memory and is written now and then, and when the
 * app goes out of sight.
 */

const isNative = Capacitor.isNativePlatform();
/** What can be tapped. */
const HIT = "a[href],button,input,select,textarea,summary,[role=button],[role=tab],[role=radio],[role=checkbox],[role=switch],[role=slider],[role=spinbutton],[role=option]";
/** What a tapped thing is a part of. */
const PART = "section,nav,header,form,details,fieldset,[role=dialog],[role=group],[role=radiogroup],[role=tablist],.field,.block,[class$=card]";
const HEADING = "h1,h2,h3,.label-line,summary b,legend";
/** Where a part has its own name: a field and a group on their line, a fold on its summary, the rest in a heading. */
const nameIn = (p: Element) => p.querySelector(p.matches(".field,fieldset,[role=group],[role=radiogroup]") ? ".label-line,legend" : p.localName === "details" ? "summary b,summary h2,summary h3,summary" : "h1,h2,h3");
const WRITE_MS = 45_000, FAR = 48, PULL = 70;
/** Longer without a touch, and nobody is looking any more. */
const STILL_MS = 60_000;
/** Back after this long is a new opening. */
const AWAY_MS = 30_000;
/** More different names than this in a day and something is wrong with them. */
const MOST = 600;

let counts: Record<string, number> = {}, fresh = new Set<string>(), date = "";
let known: Set<string> | null = null, counting = true, timer: ReturnType<typeof setTimeout> | undefined;
let texts: { lang: Lang; of: Texts; cache: Map<string, string | null> } | null = null;

/** Texts change with the language; what was looked up once is remembered. */
function key(text: string | null | undefined): string | null {
  const lang = document.documentElement.lang === "en" ? "en" : "uk", s = text ?? "";
  if (texts?.lang !== lang) texts = { lang, of: textsOf(textsIn(lang)), cache: new Map() };
  if (s.length > 200) return null;
  const { cache, of } = texts;
  if (!cache.has(s)) { if (cache.size > 3000) cache.clear(); cache.set(s, keyOf(of, s)); }
  return cache.get(s)!;
}

/** One more of something. */
export function tally(name: string, by = 1) {
  if (!counting || by <= 0) return;
  const today = iso(new Date());
  if (date && date !== today) void write();
  date = today;
  if (!(name in counts) && Object.keys(counts).length > MOST) return;
  counts[name] = (counts[name] ?? 0) + by;
  timer ??= setTimeout(() => void write(), WRITE_MS);
}

/** This browser or phone, by a random name. */
function device(): string {
  const K = "fitnes.device";
  try {
    const had = localStorage.getItem(K);
    if (had) return had;
    const made = Math.random().toString(36).slice(2, 8);
    localStorage.setItem(K, made);
    return made;
  } catch { return "x"; }
}

let writing: Promise<void> = Promise.resolve();
/** Puts what was counted into the day's record. It goes to the account with the next round, never by itself. */
export function write(): Promise<void> {
  clearTimeout(timer); timer = undefined;
  if (!Object.keys(counts).length && !fresh.size) return writing;
  const n = counts, seen = [...fresh], on = date || iso(new Date());
  counts = {}; fresh = new Set();
  return (writing = writing.then(async () => {
    if ((await getSettings()).usage === "off") return;
    const id = `use-${on}-${device()}`;
    await db.transaction("rw", db.items, async () => {
      const cur = (await db.items.get(id)) as UsageItem | undefined, was = cur && !cur.deleted ? cur : undefined;
      const all = [...new Set([...(was?.seen ?? []), ...seen])];
      const next: UsageItem = { id, kind: "usage", date: on, device: device(), ...(isNative ? { phone: true as const } : {}), n: added(was?.n, n), ...(all.length ? { seen: all } : {}), updatedAt: new Date().toISOString() };
      await db.items.put(next);
    });
  }).catch(() => { /* no room or no storage: a lost count harms nobody */ }));
}

/** Reads what there is: whether the hundred days are over, and what was on the screen before. */
async function look() {
  const items = (await db.items.where("kind").equals("usage").toArray()) as UsageItem[], live = items.filter((i) => !i.deleted);
  counting = (await getSettings()).usage !== "off" && !usageSpan(items, iso(new Date()))?.done;
  if (!counting) { counts = {}; fresh.clear(); }
  known = new Set(live.flatMap((i) => i.seen ?? []));
}

/** Erases the count on every device; the next touch begins a new one. */
export async function eraseUsage() {
  await write();
  const now = new Date().toISOString();
  await db.transaction("rw", db.items, async () => {
    const all = (await db.items.where("kind").equals("usage").toArray()) as UsageItem[];
    await db.items.bulkPut(all.filter((i) => !i.deleted).map((i) => ({ id: i.id, kind: "usage", deleted: true, updatedAt: now }) as UsageItem));
  });
  await look();
}
/** Turned on or off in the settings: from now on. */
export const usageTurned = () => look();

/** The app's own words on a thing: what it is called for those who don't see it, or the first text in it that is the app's. */
function wordOn(el: Element): string | null {
  const said = key(el.getAttribute("aria-label")) ?? key(el.textContent);
  if (said) return said;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let i = 0, n = walk.nextNode(); n && i < 8; n = walk.nextNode(), i++) { const k = key(n.textContent); if (k) return k; }
  return null;
}
const kindOf = (el: Element) => {
  const cls = [...el.classList].find((c) => !["on", "primary", "open"].includes(c)), tag = el.localName;
  return el instanceof HTMLInputElement ? `input:${el.type}` : tag + (cls && /^[\w-]+$/.test(cls) ? "." + cls : "");
};
/** An answer of the record says something about the person: only that one was given is counted, never which. */
const isAnswer = (el: Element) => !!el.closest(".answers") || (["/", "/diary"].includes(page ?? "") || !!page?.startsWith("/log")) && el.matches("[role=radio],[aria-pressed],input[type=checkbox]");
/** On the screen, and not folded away. */
const onScreen = (el: Element) => (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0);
function whatIs(el: Element): string {
  if (isAnswer(el)) return "use.answer";
  const to = el.localName === "a" ? el.getAttribute("href") : null;
  if (to?.startsWith("#/")) { const p = pageOf(to.slice(1), iso(new Date())); if (p) return "→" + p; }
  const label = el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ? el.labels?.[0] : null;
  return (el.getAttribute("aria-label") ? key(el.getAttribute("aria-label")) : null) ?? (label ? wordOn(label) : null) ?? (el.localName === "select" ? null : wordOn(el)) ?? kindOf(el);
}
/** The nearest part of the page with a name of the app's own; else the kind of the nearest part. */
function partOf(el: Element): string {
  let kind = "";
  for (let p = el.parentElement?.closest(PART); p; p = p.parentElement?.closest(PART)) {
    const head = nameIn(p), name = key(p.getAttribute("aria-label")) ?? (head && !el.contains(head) ? key(head.textContent) : null);
    if (name) return name;
    kind ||= kindOf(p);
  }
  return kind;
}

let page: string | null = null, since = 0, touched = 0, spent = 0, deep = 0;
/** Adds the time since the last touch: all of it, or as much as someone may look without touching. */
function live() {
  const now = Date.now();
  if (since) spent += Math.min(now - Math.max(since, touched), STILL_MS);
  touched = now;
}
function depth() {
  const all = document.documentElement.scrollHeight, see = window.innerHeight;
  if (all > see * 1.2) deep = Math.max(deep, Math.min(4, Math.ceil(((window.scrollY + see) / all) * 4 - 0.05)));
}
function leave() {
  if (page && since) {
    live();
    tally(`d|${page}`, Math.round(spent / 1000));
    if (deep) tally(`b|${page}|${deep}`);
  }
  since = 0; spent = 0; deep = 0;
}
function enter() { since = touched = Date.now(); }

let scan: ReturnType<typeof setTimeout> | undefined;
/** What can be tapped here, noted the first time it is on the screen. */
function noteSeen() {
  if (!counting || !page || !known) return;
  for (const el of document.querySelectorAll(HIT)) {
    if (el.closest(".tabbar") || !onScreen(el)) continue;
    const id = `${page}|${partOf(el)}|${whatIs(el)}`;
    if (known.has(id) || fresh.size > MOST) continue;
    known.add(id); fresh.add(id);
    timer ??= setTimeout(() => void write(), WRITE_MS);
  }
}

/** A little later, when nothing is moving: after a page has opened or something on it was unfolded. */
function lookRound() {
  clearTimeout(scan);
  scan = setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(noteSeen, { timeout: 4000 }) : noteSeen()), 1500);
}

/** The page on the screen now; called at every move inside the app. */
export function usagePage(path: string) {
  const next = pageOf(path, iso(new Date()));
  if (next === page || !next) return;
  leave();
  page = next;
  if (document.visibilityState === "visible") { enter(); tally(`p|${page}`); }
  lookRound();
}

function tapped(e: MouseEvent) {
  // A key press or the code itself clicks too; a label passes its tap on to its field.
  const at = e.target instanceof Element ? e.target : null;
  if (!at || !page || !counting || !e.isTrusted) return;
  live();
  const el = at.closest(HIT);
  if (el) { tally(`t|${el.closest(".tabbar") ? "" : page}|${el.closest(".tabbar") ? "" : partOf(el)}|${whatIs(el)}`); lookRound(); return; }
  if (at.closest("label") || getComputedStyle(at).cursor === "pointer" || at === document.body || at === document.documentElement || at.localName === "main") return;
  // Words there may be about the person's day, so only a heading is called by its name.
  const head = at.closest(HEADING);
  tally(`x|${page}|${partOf(at)}|${(head && wordOn(head)) ?? kindOf(at)}`);
}

let finger: { x: number; y: number; at: Element; top: boolean } | null = null;
function down(e: TouchEvent) {
  live();
  const f = e.touches[0];
  finger = e.touches.length === 1 && e.target instanceof Element ? { x: f.clientX, y: f.clientY, at: e.target, top: window.scrollY <= 0 } : null;
}
function up(e: TouchEvent) {
  const a = finger, b = e.changedTouches[0];
  finger = null;
  if (!a || !page) return;
  const dx = b.clientX - a.x, dy = b.clientY - a.y;
  const way = Math.abs(dx) >= FAR && Math.abs(dx) > 2 * Math.abs(dy) ? (dx < 0 ? "left" : "right") : a.top && dy > PULL && dy > 2 * Math.abs(dx) ? "down" : null;
  if (way) tally(`s|${page}|${a.at.isConnected ? partOf(a.at) : ""}|${way}`);
}

function opened() {
  tally(`o|${isNative ? "app" : matchMedia("(display-mode: standalone)").matches ? "pwa" : "web"}`);
  tally(`h|${String(new Date().getHours()).padStart(2, "0")}`);
}

/** Starts counting; once, for the page on the screen (never for the phone's background rounds). */
export function startUsage() {
  void look();
  opened();
  let gone = 0;
  document.addEventListener("click", tapped, { capture: true, passive: true });
  document.addEventListener("touchstart", down, { capture: true, passive: true });
  document.addEventListener("touchend", up, { capture: true, passive: true });
  window.addEventListener("scroll", () => { live(); depth(); }, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { leave(); gone = Date.now(); void write(); return; }
    void look();
    if (gone && Date.now() - gone > AWAY_MS) { opened(); if (page) tally(`p|${page}`); }
    enter();
  });
  window.addEventListener("pagehide", () => { leave(); void write(); });
}
