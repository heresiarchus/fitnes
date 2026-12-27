import { Link } from "react-router-dom";
import { cloudSync } from "../cloud/sync";
import { useSession } from "../cloud/client";
import { forgetSyncConfig, useOldCopyResult, useSyncConfig } from "../db";
import { useI18n } from "../i18n";
import { retireOldCopy, useOldCopy } from "../sync/oldCopy";
import { ask } from "./Ask";
import { Head } from "./Head";

const WEEK = 7 * 864e5;

/** The last move from the old GitHub copy: seen only while it lasts, and its result for a week. */
export function OldCopyCard() {
  const { t } = useI18n();
  const cfg = useSyncConfig();
  const result = useOldCopyResult();
  const session = useSession();
  const s = useOldCopy();
  if (!cfg) {
    if (!result || Date.now() - Date.parse(result.at) > WEEK) return null;
    return <section className="block"><Head title={t("old.title")} /><p className="status ok" style={{ margin: 0 }}>{t(result.added ? "old.doneAdded" : "old.done", { n: result.added })}</p></section>;
  }
  async function forget() {
    if (await ask({ title: t("old.forgetQ"), text: t("old.forgetText"), yes: t("old.forget") })) await forgetSyncConfig();
  }
  return (
    <section className="block">
      <Head title={t("old.title")} help={t("old.help")} />
      <p className={"status" + (s.state === "error" ? " err" : "")} style={{ margin: 0 }} role="status">
        {!session ? t("old.signIn") : s.state === "error" ? t(`old.err.${s.error ?? "network"}`) : t("old.moving")}
      </p>
      <div className="actions">
        {!session ? <Link className="btn" to="/settings/account">{t("acc.signIn")}</Link>
          : s.state === "error" && <button type="button" onClick={() => void retireOldCopy(cloudSync, true)}>{t("old.retry")}</button>}
        {s.state === "error" && <button type="button" className="danger" onClick={forget}>{t("old.forget")}</button>}
      </div>
    </section>
  );
}
