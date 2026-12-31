import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Lang } from "../lib/types";
import { withForms } from "./plural";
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

/** The language to speak now: the chosen one once its texts are here, Ukrainian until then. */
export const spoken = (lang: Lang): Lang => (dicts[lang] ? lang : "uk");

/** All texts of a language, as far as they are loaded. */
export const textsIn = (lang: Lang): Record<string, string> => dicts[lang] ?? uk;

export function translate(lang: Lang, key: MessageKey, vars?: Vars): string {
  return fill(dicts[lang]?.[key] ?? uk[key] ?? key, vars, lang);
}

/** Puts the values into a text: `{n}` is the value, `{n|день|дні|днів}` the word that goes with it. */
export function fill(text: string, vars: Vars | undefined, lang: Lang): string {
  let s = vars ? withForms(text, vars, lang) : text;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  return s;
}

export const makeT = (lang: Lang): TFn => (key, vars) => translate(lang, key, vars);

const I18nContext = createContext<{ lang: Lang; t: TFn }>({ lang: "uk", t: makeT("uk") });

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const [, setLoaded] = useState(0);
  useEffect(() => { if (!dicts[lang]) void loadLang(lang).then(() => setLoaded((n) => n + 1)); }, [lang]);
  // The language changes together with its texts: whatever remembers words by the language makes them anew.
  const now = spoken(lang);
  return <I18nContext.Provider value={{ lang: now, t: makeT(now) }}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
