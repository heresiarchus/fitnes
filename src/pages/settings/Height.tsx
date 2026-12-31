import { Head } from "../../components/Head";
import { updateSettings } from "../../db";
import { useI18n } from "../../i18n";
import type { Settings } from "../../lib/types";

export function Height({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  return (
    <section className="block">
      <div className="field"><Head as="label" title={t("ht.label")} help={t("h.data.height")} />
        <input type="number" aria-label={t("ht.label")} inputMode="numeric" min={120} max={230} defaultValue={settings.heightCm ?? ""} placeholder="180"
          onBlur={(e) => { const v = Number(e.target.value); void updateSettings({ heightCm: v >= 120 && v <= 230 ? v : null, heightAsked: true }); }} />
      </div>
    </section>
  );
}
