import type { MessageKey, TFn } from "../i18n";
import { addDays, daysBetween, iso, parseIso } from "./date";
import type { UsageItem } from "./types";

/*
 * How the app is used, counted for 100 days to see what to make better. Each day of a device is a
 * list of names with numbers:
 *   o|app            opened (app, installed page or browser)       h|08  at this hour
 *   w|log            opened by a widget, a quick action or a reminder
 *   p|page           a page was shown, d|page seconds on it, b|page|3 scrolled down to its third quarter
 *   t|page|part|what tapped, x|page|part|what tapped where nothing happens
 *   s|page|part|left a sideways flick (left, right) or a pull down
 * A name is a key of the app's own texts, a page or a kind of button. What a person writes, and
 * whatever isn't a text of the app, has no name here and can't get in; of an answer it is only known that one was given.
 */

export const USAGE_DAYS = 100;

/** Every page with its name; what isn't here isn't counted. */
export const PAGES: Record<string, MessageKey[]> = {
  "/": ["nav.overview"],
  "/log": ["nav.log"], "/log?past": ["nav.log", "use.past"], "/log?ahead": ["nav.log", "use.ahead"],
  "/diary": ["nav.diary"],
  "/more": ["nav.analytics"], "/more/good": ["nav.analytics", "good.title"],
  ...Object.fromEntries((["move", "weight", "sleep", "health"] as const).map((a) => [`/more/${a}`, ["nav.analytics", `an.area.${a}`] as MessageKey[]])),
  "/more/own": ["nav.analytics", "own.pageTitle"],
  "/history": ["more.calendar"], "/history?list": ["more.list"], "/reports": ["more.reports"],
  "/settings": ["nav.settings"],
  ...Object.fromEntries((["account", "connect", "sources", "goals", "reminders", "widget", "layout", "view", "habits", "look", "program", "data", "about"] as const).map((c) => [`/settings/${c}`, ["nav.settings", `cat.${c}`] as MessageKey[]])),
};

/** The page of an address inside the app; null for one that only leads further. Dates and the ids of own fields stay out. */
export function pageOf(path: string, today: string): string | null {
  const [way, query = ""] = path.split("?"), q = new URLSearchParams(query), date = q.get("date");
  const page = way.startsWith("/more/own/") ? "/more/own"
    : way === "/log" && date && date !== today ? (date < today ? "/log?past" : "/log?ahead")
    : way === "/history" && q.get("view") === "list" ? "/history?list" : way;
  return page in PAGES ? page : null;
}

/** The app's texts turned around: from what is on the screen to its key. */
export interface Texts { exact: Map<string, MessageKey>; like: { re: RegExp; part: string; key: MessageKey }[] }
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** Letters enough to tell one text with a value inside from another. */
const LETTERS = 5;

export function textsOf(dict: Record<string, string>): Texts {
  const exact = new Map<string, MessageKey>(), like: Texts["like"] = [];
  for (const [key, raw] of Object.entries(dict) as [MessageKey, string][]) {
    const text = tidy(raw);
    if (!text.includes("{")) { if (/\p{L}{2}/u.test(text) && !exact.has(text)) exact.set(text, key); continue; }
    const parts = text.split(/\{[^{}]*\}/), part = parts.reduce((a, b) => (b.length > a.length ? b : a));
    if ((part.match(/\p{L}/gu)?.length ?? 0) < LETTERS) continue;
    like.push({ re: new RegExp(`^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+?")}$`, "u"), part, key });
  }
  like.sort((a, b) => b.part.length - a.part.length);
  return { exact, like };
}

/** The key of a text of the app, null for anything else: a person's own words have no key. */
export function keyOf(x: Texts, text: string | null | undefined): MessageKey | null {
  const s = tidy(text ?? "");
  if (s.length < 2 || s.length > 160) return null;
  return x.exact.get(s) ?? x.like.find((l) => s.includes(l.part) && l.re.test(s))?.key ?? null;
}

/** Two counts put together. */
export function added(a: Record<string, number> | undefined, b: Record<string, number>): Record<string, number> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + v;
  return out;
}

const live = (items: UsageItem[]) => items.filter((i) => !i.deleted);

export interface UsageSpan { from: string; /** The last day that counts. */ till: string; /** 1 on the first day. */ day: number; done: boolean }
/** Where the count is; null before anything was counted. */
export function usageSpan(items: UsageItem[], today: string): UsageSpan | null {
  const from = live(items).map((i) => i.date).sort()[0];
  if (!from) return null;
  const day = daysBetween(from, today) + 1;
  return { from, till: iso(addDays(parseIso(from), USAGE_DAYS - 1)), day: Math.min(day, USAGE_DAYS), done: day > USAGE_DAYS };
}

export interface Line { page: string; part: string; what: string; n: number; days: number; last: string }
export interface PageUse { page: string; opened: number; days: number; seconds: number; /** Visits by the lowest quarter reached, of those longer than the screen. */ depth: [number, number, number, number]; /** Opened in the last 30 days. */ late: number }
export interface UsageSum {
  days: number; phone: number; web: number; opened: number; seconds: number;
  pages: PageUse[]; taps: Line[]; missed: Line[]; flicks: Line[]; ways: [string, number][]; hours: number[]; untouched: { page: string; part: string; what: string }[];
}

/** The form is one, whichever day it is open for: what was used on one of them isn't unused on another. */
const sameLog = (id: string) => id.replace(/^\/log\?\w+/, "/log");

/** All days and devices together. */
export function sumUsage(items: UsageItem[]): UsageSum {
  const list = live(items), last = list.map((i) => i.date).sort().at(-1) ?? "", lateFrom = last && iso(addDays(parseIso(last), -29));
  const pages = new Map<string, PageUse & { on: Set<string> }>(), lines = { t: new Map<string, Line & { on: Set<string> }>(), x: new Map(), s: new Map() } as Record<string, Map<string, Line & { on: Set<string> }>>;
  const ways = new Map<string, number>(), hours = Array.from({ length: 24 }, () => 0), seen = new Set<string>();
  let opened = 0;
  const page = (p: string) => pages.get(p) ?? pages.set(p, { page: p, opened: 0, days: 0, seconds: 0, depth: [0, 0, 0, 0], late: 0, on: new Set() }).get(p)!;
  for (const i of list) {
    i.seen?.forEach((s) => seen.add(s));
    for (const [key, n] of Object.entries(i.n)) {
      const [kind, a = "", b = "", c = ""] = key.split("|");
      if (kind === "o") { opened += n; ways.set(a, (ways.get(a) ?? 0) + n); }
      else if (kind === "w") ways.set("w:" + a, (ways.get("w:" + a) ?? 0) + n);
      else if (kind === "h") hours[Number(a)] += n;
      else if (kind === "p") { const p = page(a); p.opened += n; p.on.add(i.date); if (i.date >= lateFrom) p.late += n; }
      else if (kind === "d") page(a).seconds += n;
      else if (kind === "b") page(a).depth[Number(b) - 1] += n;
      else if (lines[kind]) {
        const id = `${a}|${b}|${c}`, l = lines[kind].get(id) ?? lines[kind].set(id, { page: a, part: b, what: c, n: 0, days: 0, last: "", on: new Set() }).get(id)!;
        l.n += n; l.on.add(i.date); if (i.date > l.last) l.last = i.date;
      }
    }
  }
  const out = (m: Map<string, Line & { on: Set<string> }>) => [...m.values()].map(({ on, ...l }) => ({ ...l, days: on.size })).sort((x, y) => y.n - x.n);
  const all = [...pages.values()].map(({ on, ...p }) => ({ ...p, days: on.size })).sort((x, y) => y.opened - x.opened);
  const used = new Set([...lines.t.keys()].map(sameLog));
  return {
    days: new Set(list.map((i) => i.date)).size, phone: new Set(list.filter((i) => i.phone).map((i) => i.date)).size, web: new Set(list.filter((i) => !i.phone).map((i) => i.date)).size,
    opened, seconds: all.reduce((n, p) => n + p.seconds, 0), pages: all, taps: out(lines.t), missed: out(lines.x), flicks: out(lines.s), ways: [...ways].sort((x, y) => y[1] - x[1]), hours,
    untouched: [...new Set([...seen].filter((s) => !used.has(sameLog(s))).map(sameLog))].map((s) => { const [p, part, what] = s.split("|"); return { page: p, part, what }; }),
  };
}

/** Pages that were never opened. */
export const unopened = (s: UsageSum) => Object.keys(PAGES).filter((p) => p !== "/log?ahead" && !s.pages.some((x) => x.page === p && x.opened));

/** The menu is on every page: its taps have no page. */
export const pageName = (page: string, t: TFn) => !page ? t("use.menu") : (PAGES[page] ?? []).map((k) => t(k)).join(" → ") || page;
/** Pages in a row of words, those of one section together: "Аналітика (Рух, Сон); Звіти". */
export function pageList(pages: string[], t: TFn): string {
  const by = new Map<string, string[]>();
  for (const p of pages) { const [top, ...rest] = (PAGES[p] ?? []).map((k) => t(k)); by.set(top, [...(by.get(top) ?? []), ...rest]); }
  return [...by].map(([top, rest]) => (rest.length ? `${top} (${rest.join(", ")})` : top)).join("; ");
}
/** A part or a button by its key; a text with values keeps their places as "…". */
export function thingName(what: string, t: TFn): string {
  if (!what) return "";
  if (what.startsWith("→")) return "→ " + pageName(what.slice(1), t);
  const own = /^[a-z]+(\.[\w-]+|:[a-z-]+)?$/.test(what) && t(what as MessageKey) === what;
  return own ? `(${what})` : tidy(t(what as MessageKey).replace(/\{[^{}|]*\|[^{}]*?([^{}|]*)\}/g, "$1").replace(/\{[^{}]*\}/g, "…"));
}

/** Everything as a text for Claude: what to do with it, then the numbers. */
export function usageReport(items: UsageItem[], t: TFn, today: string): string {
  const s = sumUsage(items), span = usageSpan(items, today);
  if (!span) return "";
  const cell = (v: string | number) => String(v).replace(/\|/g, "/"), row = (...c: (string | number)[]) => `| ${c.map(cell).join(" | ")} |`;
  const table = (head: string, rows: string[]) => (rows.length ? [row(...head.split("; ")), row(...head.split("; ").map(() => "---")), ...rows] : [t("use.r.none")]);
  const place = (l: { page: string; part: string }) => { const p = pageName(l.page, t), part = thingName(l.part, t); return part && !p.endsWith(part) ? `${p} → ${part}` : p; };
  const lines = (list: Line[]) => list.map((l) => row(place(l), thingName(l.what, t), l.n, l.days, l.last));
  const min = (sec: number) => Math.round(sec / 60), asleep = new Map<string, string[]>();
  for (const u of s.untouched) asleep.set(place(u), [...(asleep.get(place(u)) ?? []), thingName(u.what, t)]);
  const way = (w: string) => (w.startsWith("w:") ? t(`use.way.${w.slice(2)}` as MessageKey) : t(`use.way.${w}` as MessageKey));
  return [
    `# ${t("use.r.title")}`, "", t("use.r.ask"), "",
    t("use.r.span", { from: span.from, to: span.done ? span.till : today, n: s.days, all: span.day, phone: s.phone, web: s.web }),
    t("use.r.sum", { n: s.opened, m: min(s.seconds) }), t("use.r.private"), "",
    `## ${t("use.r.pages")}`, ...table(t("use.r.pagesHead"), s.pages.map((p) => { const long = p.depth.reduce((a, b) => a + b, 0); return row(pageName(p.page, t), p.opened, p.days, min(p.seconds), p.opened ? Math.round(p.seconds / p.opened) : 0, long ? `${Math.round((p.depth[3] / long) * 100)}%` : "—", p.late); })),
    ...(unopened(s).length ? ["", `${t("use.never")}: ${pageList(unopened(s), t)}`] : []), "",
    `## ${t("use.r.taps")}`, ...table(t("use.r.lineHead"), lines(s.taps)), "",
    `## ${t("use.r.untouched")}`, ...(asleep.size ? [...asleep].map(([p, w]) => `- ${p}: ${[...new Set(w)].join("; ")}`) : [t("use.r.none")]), "",
    `## ${t("use.r.missed")}`, ...table(t("use.r.lineHead"), lines(s.missed)), "",
    `## ${t("use.r.flicks")}`, ...table(t("use.r.lineHead"), s.flicks.map((l) => row(place(l), t(`use.flick.${l.what}` as MessageKey), l.n, l.days, l.last))), "",
    `## ${t("use.r.ways")}`, ...s.ways.map(([w, n]) => `- ${way(w)}: ${n}`), "",
    `## ${t("use.r.hours")}`, s.hours.map((n, h) => (n ? `${String(h).padStart(2, "0")}:00 — ${n}` : "")).filter(Boolean).join(", ") || t("use.r.none"),
  ].join("\n");
}
