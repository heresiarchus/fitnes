import { Head } from "../../components/Head";
import { checkForUpdate } from "../../components/PwaPrompt";
import { useI18n } from "../../i18n";
import type { Settings } from "../../lib/types";
import { APK_URL } from "../../native";
import { stamp, useKept } from "./common";

/** The version of the site and, on the phone, of the shell round it. */
export function About({ settings, shell }: { settings: Settings; /** A newer shell than the one here, if there is one. */ shell: string | null }) {
  const { t } = useI18n();
  const [verMsg, setVerMsg] = useKept("about.checked", "");
  return (
    <section className="block">
      <Head title={t("ver.title")} help={t("h.about.ver")} right={<span className="status num">{t("ver.built", { t: stamp(__BUILD_TIME__, settings.lang) })}</span>} />
      <div className="actions">
        <button type="button" onClick={() => { void checkForUpdate().then(() => setVerMsg(t("ver.checked"))); }}>{t("ver.check")}</button>
      </div>
      {verMsg && <span className="status" role="status">{verMsg}</span>}
      {shell && (
        <>
          <p className="help-text">{t("ver.shell", { v: shell })}</p>
          <a className="btn primary block" href={APK_URL}>{t("ver.shellGet")}</a>
        </>
      )}
    </section>
  );
}
