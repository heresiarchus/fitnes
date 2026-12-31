import { createContext, type Dispatch, type ReactNode, type SetStateAction, useCallback, useContext, useState } from "react";
import { Head } from "../../components/Head";
import type { Lang } from "../../lib/types";

export type Status = { text: string; kind?: "ok" | "err" };

/** A settings sub-heading with its explanation behind "?". */
export const SubH = ({ title, help }: { title: string; help: string }) => <div className="sub-h-help"><Head as="label" title={title} help={help} /></div>;

const locale = (lang: Lang) => (lang === "uk" ? "uk-UA" : "en-GB");
/** "27.12, 18:10" */
export const stamp = (x: string, lang: Lang) => new Date(x).toLocaleString(locale(lang), { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const clock = (x: string, lang: Lang) => new Date(x).toLocaleTimeString(locale(lang), { hour: "2-digit", minute: "2-digit" });

type All = Record<string, unknown>;
const Kept = createContext<[All, Dispatch<SetStateAction<All>>]>([{}, () => {}]);

/** Holds what the categories keep; it lives as long as the person stays anywhere in the settings. */
export function KeepState({ children }: { children: ReactNode }) {
  return <Kept value={useState<All>({})}>{children}</Kept>;
}

/**
 * As useState, but the value stays while another category is open: a typed address, or how the loading
 * of a year of history ended. The key is the category and the thing, "connect.hc".
 */
export function useKept<T>(key: string, first: T): [T, (v: T) => void] {
  const [all, setAll] = useContext(Kept);
  const set = useCallback((v: T) => setAll((a) => ({ ...a, [key]: v })), [key, setAll]);
  return [key in all ? all[key] as T : first, set];
}
