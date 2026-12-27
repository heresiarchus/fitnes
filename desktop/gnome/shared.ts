// What the widget takes from the app, so both always count the same. build.mjs makes shared.js of it.
import { SUPABASE_KEY, SUPABASE_URL } from "../../src/cloud/config";
import type { MessageKey } from "../../src/i18n";
import { dayPhase, iso } from "../../src/lib/date";
import type { DayEntry, DaysMap, Lang, Settings } from "../../src/lib/types";
import { widgetData, type WidgetData } from "../../src/lib/widget";

export { dayPhase, SUPABASE_KEY, SUPABASE_URL };
/** Written by build.mjs: the app's texts the widget needs, and the colours of its sky. */
declare const __TEXTS__: Record<Lang, Record<string, string>>;
declare const __SKY__: { light: Record<string, Record<string, string>>; dark: Record<string, Record<string, string>> };
export const sky = () => __SKY__;

export interface AccountRow { kind: string; id: string; data: Record<string, unknown> }

/** The account's rows (the settings and this week's days) as the numbers to show; null while the account is empty. */
export function summary(rows: AccountRow[], now: Date, texts: Record<Lang, Record<string, string>> = __TEXTS__): (WidgetData & { changed: string | null }) | null {
  const settings = rows.find((r) => r.kind === "settings")?.data as Settings | undefined;
  if (!settings) return null;
  const days: DaysMap = {};
  for (const r of rows) if (r.kind === "day" && !r.data.deleted) days[r.id] = r.data as unknown as DayEntry;
  const lang: Lang = settings.lang === "en" ? "en" : "uk";
  const t = (key: MessageKey, vars?: Record<string, string | number>) => Object.entries(vars ?? {}).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), texts[lang][key] ?? key);
  return { ...widgetData(days, settings, t, lang, now), changed: days[iso(now)]?.updatedAt ?? null };
}
