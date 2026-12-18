import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Lang } from "../lib/types";
import { uk, type MessageKey } from "./uk";

export type { MessageKey };
export type Vars = Record<string, string | number>;
export type TFn = (key: MessageKey, vars?: Vars) => string;

// Ukrainian ships with the app; English is fetched only when someone picks it.
const dicts: Partial<Record<Lang, Record<MessageKey, string>>> = { uk };
let enLoading: Promise<void> | null = null;

/** Makes sure a language's texts are loaded (call before translating outside React). */
export function loadLang(lang: Lang): Promise<void> {
  if (dicts[lang]) return Promise.resolve();
  enLoading ??= import("./en").then((m) => { dicts.en = m.en; });
  return enLoading;
}

export function translate(lang: Lang, key: MessageKey, vars?: Vars): string {
  let s = dicts[lang]?.[key] ?? uk[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  return s;
}

export const makeT = (lang: Lang): TFn => (key, vars) => translate(lang, key, vars);

const I18nContext = createContext<{ lang: Lang; t: TFn }>({ lang: "uk", t: makeT("uk") });

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const [, setLoaded] = useState(0);
  useEffect(() => { if (!dicts[lang]) void loadLang(lang).then(() => setLoaded((n) => n + 1)); }, [lang]);
  return <I18nContext.Provider value={{ lang, t: makeT(lang) }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
