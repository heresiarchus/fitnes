import { describe, expect, it } from "vitest";
import { makeT } from "../i18n";
import { en } from "../i18n/en";
import { uk } from "../i18n/uk";
import { makeBackup } from "./backup";
import { DEFAULT_SETTINGS } from "./settings";
import type { UsageItem } from "./types";
import { added, keyOf, pageName, pageOf, PAGES, sumUsage, textsOf, thingName, unopened, usageReport, usageSpan } from "./usage";

const t = makeT("uk"), texts = textsOf(uk);
const day = (date: string, n: Record<string, number>, more: Partial<UsageItem> = {}): UsageItem => ({ id: `use-${date}-aaa`, kind: "usage", date, device: "aaa", phone: true, n, updatedAt: date + "T10:00:00.000Z", ...more });

describe("names", () => {
  it("knows a page without its dates and ids", () => {
    const today = "2027-01-10";
    expect(pageOf("/", today)).toBe("/");
    expect(pageOf("/log?date=2027-01-10&at=evening", today)).toBe("/log");
    expect(pageOf("/log?date=2027-01-09", today)).toBe("/log?past");
    expect(pageOf("/history?view=list", today)).toBe("/history?list");
    expect(pageOf("/more/own/h-lzx81-secret", today)).toBe("/more/own");
    expect(pageOf("/m/steps", today)).toBeNull();
    expect(pageOf("/more/whatever", today)).toBeNull();
  });
  it("has a name for every page in both languages", () => {
    for (const p of Object.keys(PAGES)) { expect(pageName(p, t)).not.toMatch(/\.|^$/); expect(pageName(p, makeT("en"))).not.toBe(""); }
  });
  it("finds the app's own texts, with and without values", () => {
    expect(keyOf(texts, " Зберегти ")).toBe("common.save");
    expect(keyOf(texts, "Зібрано 100 днів: 01.01.2027 – 10.04.2027")).toBe("use.done");
    expect(keyOf(textsOf(en), "Save")).toBe("common.save");
  });
  it("has no name for what a person wrote", () => {
    for (const s of ["Посварились із Оленою", "Таблетки від тиску 5 мг", "болить спина після чергування", "97,8", "31", "31 грудня, четвер", "a@b.com", "", "ю"]) expect(keyOf(texts, s), s).toBeNull();
  });
  it("shows a text with values without them", () => {
    expect(thingName("use.day", t)).toBe("День … зі …, до …");
    expect(thingName("use.offKept", t)).not.toMatch(/[{}|]/);
    expect(thingName("button.chip", t)).toBe("(button.chip)");
    expect(thingName("input:number", t)).toBe("(input:number)");
    expect(thingName("→/settings/look", t)).toBe("→ Налаштування → Вигляд");
    for (const k of Object.keys(uk)) expect(thingName(k, t), k).not.toMatch(/[{}]/);
  });
});

describe("the hundred days", () => {
  it("counts from the first day on any device to the hundredth", () => {
    const items = [day("2027-01-03", {}), day("2027-01-01", {}, { id: "use-2027-01-01-bbb", device: "bbb" })];
    expect(usageSpan([], "2027-01-01")).toBeNull();
    expect(usageSpan(items, "2027-01-01")).toEqual({ from: "2027-01-01", till: "2027-04-10", day: 1, done: false });
    expect(usageSpan(items, "2027-04-10")).toMatchObject({ day: 100, done: false });
    expect(usageSpan(items, "2027-04-11")).toMatchObject({ day: 100, done: true });
  });
  it("begins anew once erased", () => {
    const gone = day("2027-01-01", {}, { deleted: true });
    expect(usageSpan([gone], "2027-02-01")).toBeNull();
    expect(usageSpan([gone, day("2027-02-01", {})], "2027-02-01")?.from).toBe("2027-02-01");
  });
});

describe("the sums and the report", () => {
  const items = [
    day("2027-01-01", { "o|app": 2, "h|08": 2, "w|log": 1, "p|/": 2, "d|/": 90, "b|/|4": 1, "t|||→/diary": 1, "t|/log|use.title|common.save": 2, "x|/|nav.overview|div.sun": 3, "s|/|section.hero|left": 1 }, { seen: ["/log|use.title|common.save", "/|nav.overview|common.edit"] }),
    day("2027-01-02", { "o|web": 1, "h|21": 1, "p|/": 1, "p|/log": 1, "d|/": 30, "b|/|2": 1, "t|/log|use.title|common.save": 1 }, { id: "use-2027-01-02-bbb", device: "bbb", phone: undefined }),
  ];
  const s = sumUsage(items);
  it("adds days and devices up", () => {
    expect(s).toMatchObject({ days: 2, phone: 1, web: 1, opened: 3, seconds: 120 });
    expect(s.pages[0]).toMatchObject({ page: "/", opened: 3, days: 2, seconds: 120, depth: [0, 1, 0, 1], late: 3 });
    expect(s.taps[0]).toMatchObject({ page: "/log", what: "common.save", n: 3, days: 2, last: "2027-01-02" });
    expect(s.untouched).toEqual([{ page: "/", part: "nav.overview", what: "common.edit" }]);
    expect(unopened(s)).toContain("/reports");
    expect(unopened(s)).not.toContain("/log");
    expect(added({ a: 1 }, { a: 2, b: 1 })).toEqual({ a: 3, b: 1 });
  });
  it("calls nothing unused that was used on the form of another day", () => {
    const seen = ["/log|form.weight|scale.weigh", "/log?past|form.weight|scale.weigh", "/log|form.bp|form.bp", "/log?past|form.bp|form.bp"];
    expect(sumUsage([day("2027-01-01", { "t|/log?past|form.weight|scale.weigh": 1 }, { seen })]).untouched).toEqual([{ page: "/log", part: "form.bp", what: "form.bp" }]);
  });
  it("tells it all in words", () => {
    expect(usageReport(items, t, "2027-01-02")).toMatchInlineSnapshot(`
      "# Як я користуюсь застосунком fitnes

      Це статистика мого особистого застосунку для здоров'я й спорту. Проаналізуй її й скажи: 1) чим я користуюсь найбільше і як це пришвидшити; 2) чого майже не торкаюсь і що з цього прибрати, сховати або зробити помітнішим; 3) де я торкаюсь повз кнопки і чого, схоже, там чекаю; 4) три зміни, які дадуть найбільше користі. Спирайся лише на ці числа, а де їх замало, так і скажи.

      Період: 2027-01-01 – 2027-01-02 (це 2 дні), застосунок відкривали 2 дні: на телефоні 1, у браузері 1.
      Відкривань: 3, разом 2 хвилини на екрані.
      Тут лише лічильники й назви кнопок. Записів, показників здоров'я й моїх власних слів немає; у дужках стоїть вид кнопки чи блоку, де напису немає або він мій.

      ## Сторінки
      | Сторінка | Відкрито | Днів | Хвилин | Секунд за раз | До самого низу | За останні 30 днів |
      | --- | --- | --- | --- | --- | --- | --- |
      | Огляд | 3 | 2 | 2 | 40 | 50% | 3 |
      | Запис | 1 | 1 | 0 | 0 | — | 1 |

      Ще не відкривано: Запис (минулий день); Щоденник; Аналітика (Мій гарний день, Рух, Вага, Сон, Здоров'я, Звички й свої поля); Календар усіх записів; Усі записи списком; Звіти; Налаштування (Акаунт, Підключення й синхронізація, Звідки беруться дані, Цілі, Нагадування, Віджет, Склад запису, Огляд і Аналітика, Звички, Вигляд, Програма, Дані, Про застосунок)

      ## Натискання
      | Де | Що | Разів | Днів | Востаннє |
      | --- | --- | --- | --- | --- |
      | Запис → Статистика користування | Зберегти | 3 | 2 | 2027-01-02 |
      | Меню внизу | → Щоденник | 1 | 1 | 2027-01-01 |

      ## Було на екрані, але жодного разу не натиснуто
      - Огляд: Змінити

      ## Торкання повз кнопки (там нічого не відбувається)
      | Де | Що | Разів | Днів | Востаннє |
      | --- | --- | --- | --- | --- |
      | Огляд | (div.sun) | 3 | 1 | 2027-01-01 |

      ## Гортання пальцем
      | Де | Що | Разів | Днів | Востаннє |
      | --- | --- | --- | --- | --- |
      | Огляд → (section.hero) | ліворуч | 1 | 1 | 2027-01-01 |

      ## Як відкривався
      - Застосунок на телефоні: 2
      - Кнопкою «+ Запис» на віджеті або з іконки: 1
      - Сайт у браузері: 1

      ## О котрій відкривався
      08:00 — 2, 21:00 — 1"
    `);
    expect(usageReport(items, makeT("uk"), "2027-01-02")).not.toMatch(/use\.|\{|undefined|NaN/);
    expect(usageReport([], t, "2027-01-02")).toBe("");
  });
  it("stays out of the backup", () => {
    expect(makeBackup([], DEFAULT_SETTINGS, items).items).toEqual([]);
  });
});
