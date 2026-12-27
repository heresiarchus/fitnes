import { useState } from "react";
import { useI18n } from "../i18n";
import { Head } from "./Head";

const ID = "fitnes@heresiarchus.github.io";

/** How to put the widget on a computer with GNOME: only in the browser, where the commands are of use. */
export function DesktopWidget() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(-1);
  const steps = [
    { text: t("wdg.gnome1"), run: `curl -L ${new URL("fitnes-gnome.zip", location.origin + location.pathname)} -o /tmp/fitnes-gnome.zip && gnome-extensions install --force /tmp/fitnes-gnome.zip` },
    { text: t("wdg.gnome2") },
    { text: t("wdg.gnome3"), run: `gnome-extensions enable ${ID} && gnome-extensions prefs ${ID}` },
    { text: t("wdg.gnome4") },
  ];
  return (
    <section className="block">
      <Head title={t("wdg.gnome")} help={t("wdg.gnomeHelp")} />
      <ol className="cmd-steps">
        {steps.map(({ text, run }, i) => (
          <li key={i}>
            <p>{text}</p>
            {run && (
              <div className="cmd">
                <code>{run}</code>
                <button type="button" className="compact" aria-label={t("wdg.copyAria", { n: i + 1 })} onClick={() => void navigator.clipboard.writeText(run).then(() => setCopied(i), () => {})}>{t(copied === i ? "doc.copied" : "diary.copy")}</button>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
