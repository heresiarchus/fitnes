import { Head } from "../../components/Head";
import { ScenePicker } from "../../components/ScenePicker";
import { updateSettings } from "../../db";
import { type MessageKey, useI18n } from "../../i18n";
import type { Lang, Settings, Theme } from "../../lib/types";
import { applyLook } from "../../look";
import { SubH } from "./common";

/** Theme, colours, language and the tone of the weekly letter. */
export function Look({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  return (
    <section className="block">
      <SubH title={t("settings.theme")} help={t("h.look.theme")} />
      <div className="seg full" role="radiogroup" aria-label={t("settings.theme")}>
        {(["light", "dark", "auto"] as const).map((th) => (
          <button key={th} type="button" role="radio" aria-checked={settings.theme === th} className={settings.theme === th ? "on" : ""} onClick={() => { applyLook(th, settings.palette); void updateSettings({ theme: th as Theme }); }}>{t(`settings.theme.${th}` as MessageKey)}</button>
        ))}
      </div>
      <SubH title={t("pal.title")} help={t("h.look.pal")} />
      <ScenePicker value={settings.palette} onPick={(p) => { applyLook(settings.theme, p); void updateSettings({ palette: p }); }} />
      <div className="fields one">
        <div className="field"><Head as="label" title={t("settings.lang")} help={t("h.look.lang")} />
          <select aria-label={t("settings.lang")} value={settings.lang} onChange={(e) => updateSettings({ lang: e.target.value as Lang })}>
            <option value="uk">Українська</option>
            <option value="en">English</option>
          </select>
        </div>
      </div>
      <SubH title={t("wk.title")} help={t("h.look.letter")} />
      <div className="seg full" role="radiogroup" aria-label={t("wk.title")}>
        {([undefined, "calm"] as const).map((x) => (
          <button key={String(x)} type="button" role="radio" aria-checked={settings.letterTone === x} className={settings.letterTone === x ? "on" : ""} onClick={() => void updateSettings({ letterTone: x })}>{t(x ? "wk.tone.calm" : "wk.tone.push")}</button>
        ))}
      </div>
    </section>
  );
}
