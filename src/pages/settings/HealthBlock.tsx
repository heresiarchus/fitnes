import { useRef } from "react";
import { Head } from "../../components/Head";
import { changeDays, useHealthState } from "../../db";
import { connectHealth, diagnoseHealth, disconnectHealth, healthReport, HISTORY_DAYS, openHealthSettings, pullHealth, QUOTA, todayHealth, type TypeReport } from "../../health";
import { type MessageKey, useI18n } from "../../i18n";
import { isSamsung } from "../../lib/healthMap";
import { applySamsung, emptySamsung, parseSamsungFile } from "../../lib/samsung";
import type { Settings } from "../../lib/types";
import { isNative, openSamsungHealth } from "../../native";
import { clock, stamp, type Status, useKept } from "./common";

/** Read from one app when several wrote them, so nothing counts twice. */
const ONE_SOURCE = new Set<TypeReport["type"]>(["steps", "workouts", "sleep", "restingHeartRate", "calories", "distance"]);

/** Health Connect: its state, reading by hand, the check of what comes; and the files of Samsung Health. */
export function HealthBlock({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const health = useHealthState();
  const samsungRef = useRef<HTMLInputElement>(null);
  const [samsung, setSamsung] = useKept<Status>("connect.samsung", { text: "" });
  const [hcMsg, setHcMsg] = useKept<Status>("connect.hc", { text: "" });
  const [diag, setDiag] = useKept<TypeReport[] | null>("connect.diag", null);
  const [steps, setSteps] = useKept<Awaited<ReturnType<typeof todayHealth>> | null>("connect.steps", null);
  const [reportMsg, setReportMsg] = useKept("connect.report", "");

  async function importSamsung(files: FileList) {
    const data = emptySamsung();
    let bad = 0;
    for (const file of Array.from(files)) {
      try { parseSamsungFile(await file.text(), data); } catch { bad += 1; }
    }
    if (samsungRef.current) samsungRef.current.value = "";
    if (!data.kinds.length) { setSamsung({ text: t("samsung.error"), kind: "err" }); return; }
    // An explicit file import applies everything in the file unless the watch is connected and a metric is set to manual.
    const all = { steps: true, exercise: true, weight: true, bp: true, sleep: true };
    const src = settings.healthLinked ? settings.sources : all;
    let counts = { steps: 0, exercise: 0, weight: 0, bp: 0 };
    const changes = await changeDays((stored) => { const r = applySamsung(stored, data, src, (k) => t(`cardio.${k}` as MessageKey)); counts = r.counts; return r.changes; });
    const skipped = data.kinds.filter((k) => !src[k]).map((k) => t(`src.${k}` as MessageKey).toLowerCase());
    const parts = [changes.length ? t("samsung.done2", counts) : t("samsung.nothing")];
    if (skipped.length) parts.push(t("samsung.skipped", { list: skipped.join(", ") }));
    if (bad) parts.push(t("samsung.badFiles", { n: bad }));
    setSamsung({ text: parts.join(" "), kind: "ok" });
  }

  async function hcConnect() {
    setHcMsg({ text: "…" });
    const r = await connectHealth();
    setHcMsg(r === "ok" ? { text: "" } : { text: t(`hc.res.${r}` as MessageKey), kind: "err" });
  }

  return (
    <section className="block">
      <Head title={t("hc.title")} help={t("h.hc")} />
      {isNative ? (
        <>
          <span className={"status" + (health?.lastError ? " err" : health?.on ? " ok" : "")} role="status">
            {!health?.on ? t("hc.state.off") : health.lastError === QUOTA ? t("hc.state.quota", { t: health.pausedUntil ? clock(health.pausedUntil, settings.lang) : "—" }) : health.lastError ? t("hc.state.error", { e: health.lastError }) : health.lastPullAt ? t("hc.state.on", { t: stamp(health.lastPullAt, settings.lang), n: health.lastCount ?? 0 }) : t("hc.state.never")}
          </span>
          <Head as="label" title={null} helpLabel={t("hc.how")} help={(
            <><p style={{ margin: "0 0 8px" }}>{t("hc.what")}</p><ol className="steps-list"><li>{t("hc.step1")}</li><li>{t("hc.step2")}</li><li>{t("hc.step3")}</li></ol></>
          )} />
          <div className="actions">
            {health?.on ? (
              <>
                <button type="button" className="primary" onClick={() => { setHcMsg({ text: "…" }); void pullHealth(30).then((n) => setHcMsg({ text: t("hc.pulled", { n }), kind: "ok" })); }}>{t("hc.pullNow")}</button>
                <button type="button" onClick={() => void openSamsungHealth()}>{t("hf.openSh")}</button>
                <button type="button" onClick={() => { setHcMsg({ text: t("hc.historyLoading") }); void connectHealth().then(() => pullHealth(HISTORY_DAYS)).then((n) => setHcMsg({ text: t("hc.pulled", { n }), kind: "ok" })); }}>{t("hc.history")}</button>
                <button type="button" onClick={() => { setDiag(null); void diagnoseHealth().then(setDiag); void todayHealth().then(setSteps).catch(() => setSteps(null)); }}>{t("hc.diag")}</button>
                <button type="button" onClick={() => void openHealthSettings()}>{t("hc.permissions")}</button>
                <button type="button" className="danger" onClick={() => void disconnectHealth()}>{t("hc.disconnect")}</button>
              </>
            ) : <button type="button" className="primary" onClick={hcConnect}>{t("hc.connect")}</button>}
          </div>
          {hcMsg.text && <span className={"status " + (hcMsg.kind ?? "")} role="status">{hcMsg.text}</span>}
          {diag && (
            <div className="diag">
              <b>{t("hc.diagTitle")}</b>
              <ul className="plain">
                {diag.map((r) => (
                  <li key={r.type} className={!r.granted || r.error || !r.count ? "bad" : "good"}>
                    <span>{t(`hc.diag.type.${r.type}` as MessageKey)}</span>
                    <span>{!r.granted ? t("hc.diag.noPerm") : r.error === QUOTA ? t("hc.diag.quota") : r.error ? r.error : !r.count ? t("hc.diag.none") : t("hc.diag.count", { n: r.count, d: (r.last ?? "").slice(0, 10) })}
                      {r.sources.length > 0 && <small>{t("hc.diag.from", { s: r.sources.join(", ") })}</small>}
                      {/* Several apps wrote the same thing: say which one counts. */}
                      {r.sources.length > 1 && r.sources.some(isSamsung) && ONE_SOURCE.has(r.type) && <small>{t("hc.diag.used")}</small>}</span>
                  </li>
                ))}
              </ul>
              {steps && (
                <ul className="diag-today">
                  <li><b>{t("hc.t.steps", { v: steps.day?.steps ?? "—", all: steps.merged })}</b></li>
                  {steps.day && Object.entries(steps.day.byDevice).map(([dev, n]) => <li key={dev}>{t("hc.t.device", { dev: t(`hc.dev.${dev}` as MessageKey) || dev, n })}</li>)}
                  <li>{t("hc.t.active", { v: steps.day?.activeMin ?? "—" })}</li>
                  <li>{t("hc.t.kcal", { a: Math.round(steps.kcal.active), tot: steps.kcal.total ?? "—", bmr: steps.kcal.bmr != null ? Math.round(steps.kcal.bmr) : "—", est: steps.kcal.estimate ?? "—" })}</li>
                  {!!steps.walks?.all && <li>{t("hc.t.walks", steps.walks)}</li>}
                  <li className="status">{t("hc.t.compare")}</li>
                </ul>
              )}
              {steps && (
                <button type="button" className="primary" onClick={() => void healthReport().then((r) => navigator.clipboard.writeText(r).then(() => setReportMsg(t("hc.report.copied")), () => setReportMsg(r)))}>{t("hc.report")}</button>
              )}
              {reportMsg && <p className="status ok" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{reportMsg}</p>}
              {steps && steps.day != null && steps.merged < steps.day.steps && <p className="help-text">{t("hc.priority")}</p>}
              <p className="status" style={{ margin: 0 }}>{t("hc.diag.hint")}</p>
            </div>
          )}
        </>
      ) : <p className="help-text">{t("hc.webOnly")}</p>}
      <details>
        <summary>{t("hc.fileImport")}</summary>
        <div className="ctx">
          <Head as="label" title={null} helpLabel={t("help.samsung.how")} help={(
            <ol className="steps-list">
              <li>{t("samsung.step1")}</li>
              <li>{t("samsung.step2")}</li>
            </ol>
          )} />
          <div className="actions">
            <button type="button" onClick={() => samsungRef.current?.click()}>{t("samsung.pick")}</button>
            <input ref={samsungRef} type="file" accept=".csv,text/csv,text/comma-separated-values" multiple hidden onChange={(e) => e.target.files?.length && importSamsung(e.target.files)} />
          </div>
          {samsung.text && <p className={"status " + (samsung.kind ?? "")} role="status">{samsung.text}</p>}
        </div>
      </details>
    </section>
  );
}
