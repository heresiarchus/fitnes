import { Head } from "../../components/Head";
import { useI18n } from "../../i18n";
import type { Settings } from "../../lib/types";
import { isNative } from "../../native";
import { type NearbyDevice, scanNearby } from "../../scale";
import { useKept } from "./common";

/** What the phone hears around: whether the scale is among it. */
export function ScaleBlock({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const [nearby, setNearby] = useKept<NearbyDevice[] | null>("connect.nearby", null);
  const [scanning, setScanning] = useKept("connect.scanning", false);
  const fmtKg = (kg: number) => (Math.round(kg * 10) / 10).toFixed(1).replace(".", settings.lang === "uk" ? "," : ".");

  return (
    <section className="block">
      <Head title={t("scale.title")} help={t("scale.help")} />
      {isNative ? (
        <>
          <div className="actions"><button type="button" onClick={() => { setNearby(null); setScanning(true); void scanNearby().then((d) => { setNearby(d); setScanning(false); }).catch(() => setScanning(false)); }} disabled={scanning}>{scanning ? t("scale.scanning") : t("scale.check")}</button></div>
          {nearby && (nearby.length ? (
            <ul className="plain dev-list">
              {nearby.slice(0, 12).map((d) => (
                <li key={d.id} className={d.reading ? "good" : ""}>
                  <b>{d.name || t("scale.noName")}</b>
                  <small>{d.reading ? t("scale.found", { kg: fmtKg(d.reading.kg), v: d.reading.variant }) : d.companies.join(" ") || "—"}{d.rssi != null ? ` · ${d.rssi} dBm` : ""}</small>
                </li>
              ))}
            </ul>
          ) : <p className="status">{t("scale.none")}</p>)}
        </>
      ) : <p className="help-text">{t("scale.webOnly")}</p>}
    </section>
  );
}
