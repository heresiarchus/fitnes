import type { Lang } from "../lib/types";

/** Which of a noun's forms goes with a number: one / few / many in Ukrainian, one / other in English. */
export function pluralForm(n: number, lang: Lang): 0 | 1 | 2 {
  const x = Math.abs(n);
  if (lang === "en") return x === 1 ? 0 : 1;
  if (!Number.isInteger(x)) return 1; // "2,5 години", "1,5 склянки"
  const tens = x % 100, ones = x % 10;
  if (tens >= 11 && tens <= 14) return 2;
  return ones === 1 ? 0 : ones >= 2 && ones <= 4 ? 1 : 2;
}

/** A number as it was put into a text ("4 310", "6,5", 12) back as a number. */
const back = (v: string | number) => (typeof v === "number" ? v : Number(v.replace(/[\s\u00a0\u202f]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".")));

/** "{n|день|дні|днів}" becomes the form that goes with `n`; with two forms the second serves for every number but one. */
export function withForms(text: string, vars: Record<string, string | number>, lang: Lang): string {
  return text.replace(/\{(\w+)\|([^{}]*)\}/g, (all, k: string, list: string) => {
    if (!(k in vars)) return all;
    const forms = list.split("|"), i = pluralForm(back(vars[k]) || 0, lang);
    return forms[i] ?? forms[forms.length - 1];
  });
}

/** "вага, тиск і щоденник". */
export const andList = (list: string[], lang: Lang) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} ${lang === "uk" ? "і" : "and"} ${list[list.length - 1]}`);

const COUNT: Record<Lang, string[]> = {
  uk: ["", "Одне", "Два", "Три", "Чотири", "П'ять", "Шість", "Сім", "Вісім", "Дев'ять"],
  en: ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"],
};
/** A small number as a sentence starts with it (of a neuter noun: "Одне питання"), a bigger one in figures. */
export const countWord = (n: number, lang: Lang) => COUNT[lang][n] || String(n);

/** Everyday units people type for their own fields, in any of the forms: "1 чашок" is shown as "1 чашка". */
const UNITS = ("чашка,чашки,чашок;склянка,склянки,склянок;сторінка,сторінки,сторінок;година,години,годин;хвилина,хвилини,хвилин;секунда,секунди,секунд;день,дні,днів;ніч,ночі,ночей;" +
  "раз,рази,разів;підхід,підходи,підходів;крок,кроки,кроків;кілометр,кілометри,кілометрів;метр,метри,метрів;літр,літри,літрів;грам,грами,грамів;кілограм,кілограми,кілограмів;" +
  "сигарета,сигарети,сигарет;таблетка,таблетки,таблеток;капсула,капсули,капсул;порція,порції,порцій;пляшка,пляшки,пляшок;ложка,ложки,ложок;келих,келихи,келихів;чарка,чарки,чарок;кава,кави,кав;" +
  "віджимання,віджимання,віджимань;присідання,присідання,присідань;повторення,повторення,повторень;урок,уроки,уроків;слово,слова,слів;глава,глави,глав;розділ,розділи,розділів;гривня,гривні,гривень;" +
  "бал,бали,балів;штука,штуки,штук;фрукт,фрукти,фруктів;затяжка,затяжки,затяжок;стік,стіки,стіків;cup,cups;glass,glasses;page,pages;hour,hours;minute,minutes;day,days;time,times;step,steps;set,sets;pill,pills;cigarette,cigarettes;bottle,bottles;portion,portions")
  .split(";").map((x) => x.split(","));

export function unitFor(n: number, unit: string): string {
  const forms = UNITS.find((f) => f.includes(unit.toLowerCase()));
  if (!forms) return unit;
  return forms[pluralForm(n, forms.length === 2 ? "en" : "uk")];
}
