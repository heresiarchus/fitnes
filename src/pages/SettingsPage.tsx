import { Fragment, type ReactNode, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AccountCard } from "../components/AccountCard";
import { Head } from "../components/Head";
import { OldCopyCard } from "../components/OldCopyCard";
import { RecordLayout } from "../components/RecordLayout";
import { UsageBlock } from "../components/Usage";
import { ViewLayout } from "../components/ViewLayout";
import { WidgetSettings } from "../components/WidgetSettings";
import { useSheetsConfig, useSyncConfig } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import type { DaysMap, Settings } from "../lib/types";
import { isNative, newerShell, notificationsAllowed } from "../native";
import { SettingsMenu } from "./SettingsMenu";
import { About } from "./settings/About";
import { KeepState } from "./settings/common";
import { DangerZone } from "./settings/DangerZone";
import { Files } from "./settings/Files";
import { Goals } from "./settings/Goals";
import { Habits } from "./settings/Habits";
import { HealthBlock } from "./settings/HealthBlock";
import { Height } from "./settings/Height";
import { Look } from "./settings/Look";
import { Program } from "./settings/Program";
import { Reminders } from "./settings/Reminders";
import { ScaleBlock } from "./settings/ScaleBlock";
import { SheetsBlock } from "./settings/SheetsBlock";
import { Sources } from "./settings/Sources";

/** Explanations that belong to a whole settings category, shown behind "?" next to its title. */
const CAT_HELP: Record<string, MessageKey> = {
  account: "acc.help", goals: "goals.help", reminders: "remind.how", sources: "src.intro", habits: "habit.manageHelp", layout: "lay.help", view: "view.help", data: "settings.dataHint",
};

/** The menu of the settings, or one category of them: each is a file in ./settings or a component of its own. */
export function SettingsPage({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const { cat } = useParams();
  const syncCfg = useSyncConfig(), sheets = useSheetsConfig();
  const [notifOk, setNotifOk] = useState(true);
  useEffect(() => { if (isNative) void notificationsAllowed().then(setNotifOk); }, []);
  const [shell, setShell] = useState<string | null>(null);
  useEffect(() => { void newerShell().then(setShell); }, []);

  const pages: Record<string, () => ReactNode> = {
    account: () => <AccountCard />,
    connect: () => <><HealthBlock settings={settings} /><SheetsBlock settings={settings} /><ScaleBlock settings={settings} /><OldCopyCard /></>,
    sources: () => <Sources settings={settings} />,
    reminders: () => <Reminders settings={settings} notifOk={notifOk} setNotifOk={setNotifOk} />,
    widget: () => <WidgetSettings settings={settings} />,
    layout: () => <RecordLayout settings={settings} />,
    view: () => <ViewLayout settings={settings} />,
    habits: () => <Habits settings={settings} />,
    look: () => <Look settings={settings} />,
    goals: () => <Goals settings={settings} />,
    program: () => <Program settings={settings} />,
    data: () => <><Height settings={settings} /><Files days={days} settings={settings} /><UsageBlock settings={settings} /><DangerZone count={Object.keys(days).length} settings={settings} /></>,
    about: () => <About settings={settings} shell={shell} />,
  };

  return (
    <KeepState>
      {!cat ? <SettingsMenu settings={settings} oldCopy={!!syncCfg} sheets={sheets} /> : (
        // Keyed by category, so help left open on one page doesn't stay open on the next.
        <Fragment key={cat}>
          <header className="page-head">
            <Link className="back" to="/settings">‹ {t("nav.settings")}</Link>
            <Head as="h1" title={t(`cat.${cat}` as MessageKey)} help={CAT_HELP[cat] ? t(CAT_HELP[cat]) : undefined} />
          </header>
          {pages[cat]?.()}
        </Fragment>
      )}
    </KeepState>
  );
}
