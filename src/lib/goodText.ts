import type { TFn } from "../i18n";
import { andList } from "../i18n/plural";
import { fmtInt } from "./format";
import { ENOUGH, type Factor, type Found, type GoodDays, shareOf } from "./goodDay";
import type { Lang } from "./types";

export const factorText = (f: Factor, t: TFn, lang: Lang) =>
  t(f.key, Object.fromEntries(Object.entries(f.vars ?? {}).map(([k, v]) => [k, typeof v === "number" ? fmtInt(v, lang) : v])));
/** Names in the middle of a sentence; the person's own ones are in quotes and stay as they are. */
const inside = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const listText = (fs: Factor[], t: TFn, lang: Lang) => andList(fs.map((f) => inside(factorText(f, t, lang))), lang);

/** What is worth naming in one sentence: the clear ones, or the best guesses while there are none. */
const NAMED = 3;
export function topOf(helps: Found[]): { fs: Factor[]; sure: boolean } {
  const sure = helps.filter((x) => x.sure);
  return { fs: (sure.length ? sure : helps).slice(0, NAMED).map((x) => x.f), sure: sure.length > 0 };
}

/** The same findings as one line of the sheet, for Claude to read: always in Ukrainian, like the rest of it. */
export function goodLine(g: GoodDays, t: TFn): string {
  const n = g.list.length, pc = (x: Found["on"]) => `${Math.round(shareOf(x) * 100)}%`;
  if (n < ENOUGH) return "";
  const name = (f: Factor) => inside(factorText(f, t, "uk"));
  const found = (title: string, l: Found[]) => (l.length ? [`${title}: ${l.map((x) => `${name(x.f)} ${pc(x.on)} проти ${pc(x.off)} (${x.on.n} і ${x.off.n} дн.${x.sure ? "" : ", ще не певно"})`).join(", ")}`] : []);
  const names = (title: string, l: Factor[]) => (l.length ? [`${title}: ${l.map(name).join(", ")}`] : []);
  return [
    `гарних днів ${g.good} із ${n} (самопочуття ${g.from === 5 ? "5" : "4 або 5"}${g.byDiary ? `, ${g.byDiary} дн. за оцінкою щоденника` : ""})`,
    ...found("частіше гарні, коли", g.helps), ...found("рідше гарні, коли", g.harms),
    ...names("різницю пояснює тип дня", g.byKind), ...names("різниці не видно", g.none),
    "це зв'язок, а не доказ причини",
  ].join("; ");
}
