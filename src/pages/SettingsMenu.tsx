import { Link } from "react-router-dom";
import { Icon, type IconName } from "../components/Card";
import { useHealthState } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import type { Settings, SheetsConfig } from "../lib/types";
import { fromWatch, SOURCE_KEYS } from "../lib/types";
import { QUOTA } from "../health";
import { useSyncStatus } from "../sync/engine";
import { useSession } from "../cloud/client";
import { cloudConfigured } from "../cloud/config";

/** Settings start page: one row per category with its current state. */
export function SettingsMenu({ settings, syncOn, sheets }: { settings: Settings; syncOn: boolean; sheets: SheetsConfig | null | undefined }) {
  const { t } = useI18n();
  const sync = useSyncStatus();
  const health = useHealthState();
  const session = useSession();
  const yes = t("menu.on"), no = t("menu.off");
  const hcOn = settings.healthLinked || !!health?.on;
  // Red only for something actually broken: Samsung not answering, the sheet not updating, the old GitHub sync failing.
  const hcBroken = !!health?.on && !!health.lastError && health.lastError !== QUOTA;
  const rows: { cat: string; icon: IconName; state: string; warn?: boolean }[] = [
    { cat: "account", icon: "user", state: !cloudConfigured() ? t("acc.notReadyShort") : session ? session.user.email ?? "" : t("acc.signedOut") },
    { cat: "connect", icon: "data", warn: hcBroken || !!sheets?.lastError || (syncOn && sync.state === "error"),
      state: [`Samsung: ${hcBroken ? t("menu.error") : hcOn ? yes : no}`, `${t("menu.table")}: ${sheets?.lastError ? t("menu.error") : sheets ? yes : no}`, ...(syncOn ? [`GitHub: ${sync.state === "error" ? t("menu.error") : yes}`] : [])].join(" · ") },
    { cat: "sources", icon: "watch", state: settings.healthLinked ? t("menu.fromWatch", { n: SOURCE_KEYS.filter((k) => fromWatch(settings, k)).length, all: SOURCE_KEYS.length }) : t("menu.manualOnly") },
    { cat: "goals", icon: "move", state: settings.goals.filter((g) => g.on).map((g) => t(`goal.${g.metric}` as MessageKey)).join(", ") || no },
    { cat: "reminders", icon: "bell", state: settings.reminders.evening.on ? `${settings.reminders.evening.time}–${settings.reminders.evening.until ?? ""}` : no },
    { cat: "habits", icon: "habits", state: t("menu.habits", { n: settings.habits.filter((h) => h.enabled).length }) },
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
