import { makeT } from "../i18n";
import { addDays, iso } from "./date";
import { goodDays } from "./goodDay";
import { goodLine } from "./goodText";
import { isPlain } from "./habits";
import { periodSummaries } from "./summaries";
import { sickBpReadings, sickBpsText, tempReadings, tempsText } from "./illness";
import type { BpEpisode, BpReading, DayEntry, DayType, DiaryItem, Flag, Habit, HabitStatus, Item, MonthItem, PainArea, Settings, Symptom, WorkoutItem } from "./types";
import { BP_SLOTS } from "./types";

type Cell = string | number;
export interface SheetTable { header: string[]; rows: Cell[][]; /** 1-based columns kept as plain text. */ textCols: number[] }
export interface SheetsPayload { format: "fitnes-sheets"; version: 1; sentAt: string; sheets: Record<string, SheetTable> }

const yn = (v: boolean | undefined): Cell => (v == null ? "" : v ? "yes" : "no");
const c = (v: string | number | null | undefined): Cell => (v == null ? "" : v);
/** The day's highest temperature, or undefined without readings. */
const tempMax = (d: DayEntry) => { const t = tempReadings(d); return t.length ? Math.max(...t.map((r) => r.value)) : undefined; };

const SYMPTOM: Record<Symptom, string> = { runny: "нежить", throat: "біль у горлі", cough: "кашель", headache: "головний біль", aches: "ломота",
  chills: "озноб", weak: "слабкість", nausea: "нудота", diarrhea: "діарея", smell: "втрата нюху чи смаку" };
const FLAG: Record<Flag, string> = { chest: "біль або тиск у грудях", dizzy: "запаморочення", breath: "задишка", palp: "серцебиття", foot: "стопа гірше" };
const PAIN: Record<PainArea, string> = { foot: "стопа", back: "спина", shoulder: "плече" };
const DAY: Record<DayType, string> = { normal: "звичайний", duty: "чергування", postduty: "відсипний", off: "вихідний" };
const STATUS: Record<HabitStatus, string> = { done: "зроблено", min: "мінімум", rest: "відпочинок", no: "ні" };
/** Numbers with a dot, so a reader that sees the sheet as CSV can't mix up decimals and columns. */
const n = (v: number) => String(Math.round(v * 10) / 10);
const hm = (min: number) => `${Math.floor(min / 60)} год ${Math.round(min % 60)} хв`;
const bpText = (r: BpReading | BpEpisode) => `${r.sys}/${r.dia}${r.pulse != null ? ` пульс ${r.pulse}` : ""}`;

/**
 * One day in plain words, for Claude reading the sheet through Google Drive: the Drive export drops
 * empty cells, so in the wide "Дні" table a value can't be matched to its column.
 */
export function daySummary(d: DayEntry, workouts: WorkoutItem[], habits: Habit[]): string {
  const p: string[] = [];
  if (d.weight != null) p.push(`вага ${n(d.weight)} кг${d.weightCond === "morning" ? " (зранку)" : d.weightCond === "other" ? " (не зранку)" : ""}`);
  if (d.steps != null) p.push(`кроки ${d.steps}`);
  if (d.distanceKm != null) p.push(`відстань ${n(d.distanceKm)} км`);
  if (d.activeKcal != null) p.push(`активні калорії ${Math.round(d.activeKcal)}`);
  if (d.walkMin) p.push(`ходьба ${d.walkMin} хв${d.walkIntensity === "moderate" ? " (помірна)" : d.walkIntensity === "light" ? " (легка)" : ""}`);
  if (d.cardioMin) p.push(`кардіо ${d.cardioMin} хв${d.cardioWhat ? ` (${d.cardioWhat})` : ""}`);
  for (const w of workouts) {
    p.push(`тренування з годинника: ${w.type} о ${w.start}, ${w.durationMin} хв${w.distanceKm ? `, ${n(w.distanceKm)} км` : ""}${w.avgHr ? `, пульс середній ${w.avgHr}` : ""}${w.maxHr ? `, макс ${w.maxHr}` : ""}`);
  }
  if (d.strength?.length) p.push(`силова: ${d.strength.map((e) => `${e.name ?? e.id ?? "вправа"} ${e.sets}×${e.reps}${e.kg ? ` з ${n(e.kg)} кг` : ""}`).join(", ")}`);
  if (d.sleepMin != null) p.push(`сон ${hm(d.sleepMin)}${d.sleepStart && d.sleepEnd ? ` (${d.sleepStart}–${d.sleepEnd})` : ""}`);
  if (d.napMin) p.push(`денний сон ${d.napMin} хв`);
  if (d.restingHr != null) p.push(`пульс спокою ${d.restingHr}`);
  const am = (["m1", "m2"] as const).map((k) => d.bp?.[k]).filter((v): v is BpReading => !!v);
  const pm = (["e1", "e2"] as const).map((k) => d.bp?.[k]).filter((v): v is BpReading => !!v);
  if (am.length) p.push(`тиск зранку ${am.map(bpText).join(", ")}`);
  if (pm.length) p.push(`тиск увечері ${pm.map(bpText).join(", ")}`);
  if (d.nightEpisode) p.push(`нічний епізод${d.episodeNote ? ` (${d.episodeNote})` : ""}`);
  if (d.bpEpisodes?.length) p.push(`тиск під час епізоду ${d.bpEpisodes.map((v) => `${v.time} ${bpText(v)}`).join(", ")}`);
  if (d.ill) p.push("хворів");
  const temps = tempReadings(d);
  if (temps.length) p.push(`температура ${temps.map((r) => `${r.time} ${n(r.value)}`).join(", ")}`);
  const sick = sickBpReadings(d);
  if (sick.length) p.push(`тиск під час хвороби ${sick.map((v) => `${v.time} ${bpText(v)}`).join(", ")}`);
  const sym = [...(d.symptoms ?? []).map((k) => SYMPTOM[k] ?? k), ...(d.symptomsOther ? [d.symptomsOther] : [])];
  if (sym.length) p.push(`симптоми: ${sym.join(", ")}`);
  const pain = (Object.entries(d.pain ?? {}) as [PainArea, number | undefined][]).filter(([, v]) => v != null && v > 0);
  if (pain.length) p.push(`біль (0–10): ${pain.map(([a, v]) => `${PAIN[a] ?? a} ${v}`).join(", ")}`);
  if (d.flags?.length) p.push(`тривожні ознаки: ${d.flags.map((f) => FLAG[f] ?? f).join(", ")}`);
  if (d.feel != null) p.push(`самопочуття ${d.feel}/5`);
  const energy = [d.energyAm != null ? `зранку ${d.energyAm}/5` : "", d.energyPm != null ? `увечері ${d.energyPm}/5` : ""].filter(Boolean);
  if (energy.length) p.push(`енергія ${energy.join(", ")}`);
  const marks: string[] = [], own: string[] = [];
  for (const m of d.habitLog ?? []) {
    const h = habits.find((x) => x.id === m.habitId), name = h?.title ?? m.habitId;
    if (h && isPlain(h)) { if (m.status !== "rest") own.push(`${name}: ${m.value === "yes" ? "так" : m.value === "no" ? "ні" : m.value ?? STATUS[m.status]}${h.measure?.unit ? ` ${h.measure.unit}` : ""}`); continue; }
    const val = m.value != null ? ` ${m.value}${h?.measure?.unit ? ` ${h.measure.unit}` : ""}` : "";
    marks.push(`${name} — ${STATUS[m.status] ?? m.status}${val}${m.reasonIfNo ? ` (${m.reasonIfNo})` : ""}`);
  }
  if (marks.length) p.push(`звички: ${marks.join(", ")}`);
  // Its own words may hold commas, so each stands apart like the app's fields do.
  p.push(...own);
  if (d.dayType) p.push(`тип дня: ${DAY[d.dayType] ?? d.dayType}`);
  if (d.note) p.push(`нотатка: ${d.note}`);
  return p.join("; ");
}

/** Builds a table; columns named in `text` are marked so the sheet keeps them as text. */
function table(header: string[], text: string[], rows: Cell[][]): SheetTable {
  return { header, rows, textCols: text.map((h) => header.indexOf(h) + 1).filter((i) => i > 0) };
}

/**
 * Everything the reporting sheet needs, one table per sheet.
 * Rules: latin column names, fixed order (new columns go to the right),
 * dates YYYY-MM-DD, times HH:MM, numbers as numbers, empty value = empty cell.
 * Diary text is included only for entries the user chose to share.
 */
/** "Дні" keeps the last 90 days; older days go to "Дні-архів". */
export const RECENT_DAYS = 90;

export function buildSheets(days: DayEntry[], items: Item[], habits: Habit[], now = new Date(), goals: Settings["goals"] = []): SheetsPayload {
  // Newest first everywhere, so a reader that sees only the first rows sees the recent ones.
  const live = days.filter((d) => !d.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const recentFrom = iso(addDays(now, -(RECENT_DAYS - 1)));
  const liveItems = items.filter((i) => !i.deleted);

  // The day's "good thing" is diary text: it leaves the device only if that diary entry is shared.
  const sharedPositive = new Set(liveItems.filter((i) => i.kind === "diary" && i.share && i.id.startsWith("dd-")).map((i) => i.id.slice(3)));
  const dayRows = live.map((d): Cell[] => [
    d.date, c(d.weight), c(d.weightCond), c(d.weightTime), c(d.steps), c(d.walkMin), c(d.walkIntensity), c(d.cardioMin), c(d.cardioWhat),
    c(d.pain?.foot), c(d.pain?.back), c(d.pain?.shoulder), (d.flags ?? []).join(" "), c(d.feel), sharedPositive.has(d.date) ? c(d.positive) : "", c(d.note),
    c(d.dayType), yn(d.partnerHere), yn(d.nightEpisode), c(d.episodeNote), c(d.energyAm), c(d.energyPm), d.noWeight ? "yes" : "", d.updatedAt,
    c(d.sleepMin), c(d.sleepStart), c(d.sleepEnd), c(d.restingHr), c(d.napMin),
    yn(d.ill), c(tempMax(d)), tempsText(tempReadings(d)), sickBpsText(sickBpReadings(d)),
    (d.symptoms ?? []).join(" "), c(d.symptomsOther), yn(d.painOn),
  ]);

  const strength: Cell[][] = [];
  const bp: Cell[][] = [];
  const temps: Cell[][] = [];
  const habitRows: Cell[][] = [];
  const extraKeys = [...new Set(habits.flatMap((h) => (h.fields ?? []).map((f) => f.key)))];
  for (const d of live) {
    for (const e of d.strength ?? []) strength.push([d.date, e.id ?? e.name ?? "", e.sets, e.reps, c(e.kg)]);
    for (const slot of BP_SLOTS) {
      const v = d.bp?.[slot];
      if (v) bp.push([d.date, slot, "", c(v.sys), c(v.dia), c(v.pulse), ""]);
    }
    for (const v of d.bpEpisodes ?? []) bp.push([d.date, "", v.time, c(v.sys), c(v.dia), c(v.pulse), "yes"]);
    for (const v of sickBpReadings(d)) bp.push([d.date, "ill", v.time, c(v.sys), c(v.dia), c(v.pulse), ""]);
    for (const r of tempReadings(d)) temps.push([d.date, r.time, r.value]);
    for (const m of d.habitLog ?? []) {
      const q = habits.find((h) => h.id === m.habitId)?.measure;
      // Words and times go to a plain-text column: a table would turn "07:30" into a date and "=…" into a formula.
      const words = q && ["text", "time", "span", "multi"].includes(q.type);
      habitRows.push([d.date, m.habitId, m.status, c(m.detail), c(m.reasonIfNo), ...extraKeys.map((k) => c(m.extra?.[k])), words ? "" : c(m.value), c(q?.unit), words ? c(m.value) : ""]);
    }
  }

  const diary = liveItems.filter((i): i is DiaryItem => i.kind === "diary").sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const months = liveItems.filter((i): i is MonthItem => i.kind === "hmonth").sort((a, b) => b.month.localeCompare(a.month));
  const workouts = liveItems.filter((i): i is WorkoutItem => i.kind === "workout").sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start));
  const dayHeader = ["date", "weight", "weightCond", "weightTime", "steps", "walkMin", "walkIntensity", "cardioMin", "cardioWhat",
    "painFoot", "painBack", "painShoulder", "flags", "feel", "positive", "note",
    "dayType", "partnerHere", "nightEpisode", "episodeNote", "energyAm", "energyPm", "noWeight", "updatedAt",
    "sleepMin", "sleepStart", "sleepEnd", "restingHr", "napMin",
    "ill", "tempMax", "temps", "sickBp", "symptoms", "symptomsOther", "painOn"];
  const dayText = ["date", "weightTime", "cardioWhat", "flags", "positive", "note", "episodeNote", "updatedAt", "sleepStart", "sleepEnd",
    "temps", "sickBp", "symptoms", "symptomsOther"];
  const byDate = Object.fromEntries(live.map((d) => [d.date, d]));
  // A rating in the diary tells about its day only where the entry itself may be read.
  const good = goodDays(byDate, { habits, goals }, diary.filter((e) => e.share), iso(now)), goodText = goodLine(good, makeT("uk"));
  const counts = new Map<string, number>();
  for (const e of diary) counts.set(e.date, (counts.get(e.date) ?? 0) + 1);

  return {
    format: "fitnes-sheets", version: 1, sentAt: now.toISOString(),
    sheets: {
      "Для Claude": table(["date", "day"], ["date", "day"], live.map((d): Cell[] => [
        d.date, daySummary(d, workouts.filter((w) => w.date === d.date).sort((a, b) => a.start.localeCompare(b.start)), habits),
      ]).filter((r) => r[1] !== "")),
      "Підсумки": table(["period", "from", "to", "summary"], ["period", "from", "to", "summary"],
        [...periodSummaries(byDate, workouts, now).map((x): Cell[] => [x.period, x.from, x.to, x.summary]), ...(goodText ? [["увесь час", good.list[0].date, good.list[good.list.length - 1].date, goodText]] : [])]),
      "Дні": table(dayHeader, dayText, dayRows.filter((r) => String(r[0]) >= recentFrom)),
      "Дні-архів": table(dayHeader, dayText, dayRows.filter((r) => String(r[0]) < recentFrom)),
      "Годинник-дні": table(["date", "stepsTotal", "sleepStart", "sleepEnd", "sleepMin", "napMin", "restingHr", "noWatch"], ["date", "sleepStart", "sleepEnd"],
        live.map((d) => {
          const none = d.steps == null && d.sleepMin == null && d.restingHr == null;
          return [d.date, c(d.steps), c(d.sleepStart), c(d.sleepEnd), c(d.sleepMin), c(d.napMin), c(d.restingHr), none ? "yes" : ""];
        })),
      "Годинник-тренування": table(["sessionId", "date", "type", "start", "end", "durationMin", "distanceKm", "avgHr", "maxHr", "kcal", "source"], ["sessionId", "date", "type", "start", "end", "source"],
        workouts.map((w) => [w.id, w.date, w.type, w.start, w.end, w.durationMin, c(w.distanceKm), c(w.avgHr), c(w.maxHr), c(w.kcal), c(w.source)])),
      "Історія-вага": table(["date", "kg", "cond", "time", "origin"], ["date", "time", "origin"],
        live.filter((d) => d.weight != null).map((d) => [d.date, d.weight!, c(d.weightCond), c(d.weightTime), c(d.weightOrigin)])),
      "Силова": table(["date", "exercise", "sets", "reps", "kg"], ["date", "exercise"], strength),
      "Тиск": table(["date", "slot", "time", "sys", "dia", "pulse", "episode"], ["date", "time"], bp),
      "Температура": table(["date", "time", "temp"], ["date", "time"], temps),
      "Звички": table(["date", "habitId", "status", "detail", "reasonIfNo", ...extraKeys, "value", "unit", "text"], ["date", "detail", "reasonIfNo", ...extraKeys, "unit", "text"], habitRows),
      "Довідник звичок": table(["id", "title", "minVersion", "enabled", "activeFrom", "activeTo", "kind"], ["id", "title", "minVersion", "activeFrom", "activeTo"],
        habits.map((h) => [h.id, h.title, h.minVersion, h.enabled ? "yes" : "no", c(h.activeFrom), c(h.activeTo), isPlain(h) ? "field" : "habit"])),
      "Щоденник": table(["id", "date", "event", "feeling", "tag", "createdAt", "rating"], ["id", "date", "event", "feeling", "createdAt"],
        diary.filter((e) => e.share).map((e) => [e.id, e.date, e.event, c(e.feeling), c(e.tag), e.createdAt, c(e.rating)])),
      "Щоденник-лічильник": table(["date", "entries"], ["date"], [...counts.entries()].map(([d, k]) => [d, k])),
      "Історія-рух": table(["month", "tracker", "run_km", "walk_km", "bike_km", "runs"], ["month"],
        months.map((m) => [m.month, m.tracker, m.runKm, m.walkKm, m.bikeKm, m.runs])),
    },
  };
}

/**
 * A short fingerprint of what the tables hold (not of when they were built), to skip sending the
 * same content again. Two different contents giving the same one is practically impossible.
 */
export function sheetsHash(p: SheetsPayload): string {
  const s = JSON.stringify(p.sheets);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(36)}-${(a >>> 0).toString(36)}-${s.length}`;
}

/** A web-app address from Apps Script looks like https://script.google.com/macros/s/…/exec */
export function isScriptUrl(url: string): boolean {
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim());
}
