import { Head } from "../../components/Head";
import { updateSettings } from "../../db";
import { type MessageKey, useI18n } from "../../i18n";
import { fromWatch, type Settings, SOURCE_KEYS } from "../../lib/types";
import { isNative } from "../../native";

/** What comes from the watch and what is typed by hand. */
export function Sources({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  return (
    <section className="block">
      {!settings.healthLinked && <p className="help-text">{isNative ? t("hc.linkFirst") : t("hc.linkFirstWeb")}</p>}
      <div className={"src-list" + (settings.healthLinked ? "" : " locked")}>
        {SOURCE_KEYS.map((k) => (
          <div className="src-row" key={k}>
            <div className="src-lbl"><Head as="label" title={t(`src.${k}` as MessageKey)} help={t(`h.src.${k}` as MessageKey)} /></div>
            <div className="seg full" role="radiogroup" aria-label={t(`src.${k}` as MessageKey)}>
              <button type="button" role="radio" disabled={!settings.healthLinked} aria-checked={fromWatch(settings, k)} className={fromWatch(settings, k) ? "on" : ""} onClick={() => updateSettings({ sources: { ...settings.sources, [k]: true } })}>{t("src.samsung")}</button>
              <button type="button" role="radio" disabled={!settings.healthLinked} aria-checked={!fromWatch(settings, k)} className={!fromWatch(settings, k) ? "on" : ""} onClick={() => updateSettings({ sources: { ...settings.sources, [k]: false } })}>{t("src.manual")}</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
