import { Link } from "react-router-dom";
import { Icon, type IconName } from "../components/Card";
import { useHealthState } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import type { Settings, SheetsConfig } from "../lib/types";
import { fromWatch, SOURCE_KEYS } from "../lib/types";
import { QUOTA } from "../health";
import { useCloudStatus } from "../cloud/sync";
import { useOldCopy } from "../sync/oldCopy";
import { useSession } from "../cloud/client";
import { isHabit } from "../lib/habits";
import { layoutCount } from "../lib/layout";
import { viewOf } from "../lib/view";
import { cloudConfigured } from "../cloud/config";

/** Settings start page: one row per category with its current state. */
export function SettingsMenu({ settings, oldCopy, sheets }: { settings: Settings; oldCopy: boolean; sheets: SheetsConfig | null | undefined }) {
  const { t } = useI18n();
  const account = useCloudStatus();
  const old = useOldCopy();
  const health = useHealthState();
  const session = useSession();
  const yes = t("menu.on"), no = t("menu.off");
  const hcOn = settings.healthLinked || !!health?.on;
  // Red only for something actually broken: the account or Samsung not answering, the sheet not updating, the old copy unreadable.
  const hcBroken = !!health?.on && !!health.lastError && health.lastError !== QUOTA;
  const ev = settings.reminders.evening;
  const rows: { cat: string; icon: IconName; state: string; warn?: boolean }[] = [
    { cat: "account", icon: "user", warn: !!session && account.state === "error", state: !cloudConfigured() ? t("acc.notReadyShort") : session ? (account.state === "error" ? t("menu.syncError") : session.user.email ?? "") : t("acc.signedOut") },
    { cat: "connect", icon: "data", warn: hcBroken || !!sheets?.lastError || (oldCopy && old.state === "error" && old.error !== "network"),
      state: [`Samsung: ${hcBroken ? t("menu.error") : hcOn ? yes : no}`, `${t("menu.table")}: ${sheets?.lastError ? t("menu.error") : sheets ? yes : no}`, ...(oldCopy ? [t("old.menu")] : [])].join(" · ") },
    { cat: "sources", icon: "watch", state: settings.healthLinked ? t("menu.fromWatch", { n: SOURCE_KEYS.filter((k) => fromWatch(settings, k)).length, all: SOURCE_KEYS.length }) : t("menu.manualOnly") },
    { cat: "goals", icon: "move", state: settings.goals.filter((g) => g.on).map((g) => t(`goal.${g.metric}` as MessageKey)).join(", ") || no },
    { cat: "reminders", icon: "bell", state: !ev.on ? no : `${ev.time}–${ev.until ?? ""}${ev.duty?.on || Object.values(ev.days ?? {}).some(Boolean) ? ` · ${t("menu.ownDays")}` : ""}` },
    { cat: "widget", icon: "widget", state: "" },
    { cat: "layout", icon: "edit", state: t("menu.layout", { n: layoutCount(settings) }) + (settings.modes?.length ? `, ${t("menu.modes", { n: settings.modes.length })}` : "") },
    { cat: "view", icon: "view", state: t("menu.view", { n: viewOf(settings, "home").length, m: viewOf(settings, "tile").length }) },
    { cat: "habits", icon: "habits", state: t("menu.habits", { n: settings.habits.filter((h) => h.enabled && isHabit(h)).length }) },
    { cat: "look", icon: "palette", state: t(`pal.${settings.palette}` as MessageKey) },
    { cat: "program", icon: "strength", state: t(`phase.${settings.phase}` as MessageKey) },
    { cat: "data", icon: "data", state: "" },
    { cat: "about", icon: "more", state: "" },
  ];
  return (
    <>
      <header className="page-head"><h1>{t("nav.settings")}</h1></header>
      <section className="block menu">
        {rows.map((r) => (
          <Link key={r.cat} className="menu-row" to={`/settings/${r.cat}`} data-c={r.icon}>
            <span className="card-ic"><Icon name={r.icon} /></span>
            <span className="menu-t"><b>{t(`cat.${r.cat}` as MessageKey)}</b><small>{t(`catSub.${r.cat}` as MessageKey)}</small>{r.state && <small className={"menu-st" + (r.warn ? " warn" : "")}>{r.state}</small>}</span>
            <span className="menu-go" aria-hidden="true">›</span>
          </Link>
        ))}
      </section>
    </>
  );
}
