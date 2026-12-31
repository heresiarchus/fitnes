import sheetsScript from "../../../docs/google-sheets-script.gs?raw";
import { Head } from "../../components/Head";
import { setSheetsConfig, useSheetsConfig } from "../../db";
import { type MessageKey, useI18n } from "../../i18n";
import { downloadFile } from "../../lib/download";
import { isScriptUrl } from "../../lib/sheets";
import type { Settings } from "../../lib/types";
import { sendSheets } from "../../sync/sheets";
import { stamp, type Status, useKept } from "./common";

/** The Google table: connecting it by the address of its script, and how the last sending went. */
export function SheetsBlock({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const sheets = useSheetsConfig();
  const [sheetUrl, setSheetUrl] = useKept("connect.url", "");
  const [sheetMsg, setSheetMsg] = useKept<Status>("connect.sheets", { text: "" });
  const [scriptCopied, setScriptCopied] = useKept("connect.copied", false);

  async function sendNow() {
    setSheetMsg({ text: "…" });
    const r = await sendSheets(true);
    setSheetMsg({ text: t(`sheets.res.${r === "off" ? "error" : r}` as MessageKey), kind: r === "ok" ? "ok" : r === "error" || r === "off" ? "err" : undefined });
  }
  async function connectSheets() {
    const url = sheetUrl.trim();
    if (!isScriptUrl(url)) { setSheetMsg({ text: t("sheets.badUrl"), kind: "err" }); return; }
    await setSheetsConfig({ url });
    setSheetUrl("");
    await sendNow();
  }
  async function copyScript() {
    try { await navigator.clipboard.writeText(sheetsScript); setScriptCopied(true); setTimeout(() => setScriptCopied(false), 2500); }
    catch { downloadFile("google-sheets-script.txt", sheetsScript, "text/plain;charset=utf-8"); }
  }

  return (
    <section className="block">
      <Head title={t("sheets.title")} help={t("sheets.help")} />
      <span className={"status" + (sheets?.lastError ? " err" : sheets?.lastSentAt ? " ok" : "")} role="status">
        {!sheets ? t("sheets.state.off") : sheets.lastError ? t("sheets.state.error", { e: sheets.lastError }) : sheets.lastSentAt ? t("sheets.state.sent", { t: stamp(sheets.lastSentAt, settings.lang) }) : t("sheets.state.never")}
      </span>
      {sheets ? (
        <div className="actions">
          <button type="button" className="danger" onClick={() => { void setSheetsConfig(null); setSheetMsg({ text: "" }); }}>{t("sheets.disconnect")}</button>
        </div>
      ) : (
        <>
          <Head as="label" title={null} helpLabel={t("sheets.how")} help={(
            <ol className="steps-list">
              <li>{t("sheets.step1")}</li>
              <li>{t("sheets.step2")}</li>
              <li>{t("sheets.step3")}</li>
              <li>{t("sheets.step4")}</li>
            </ol>
          )} />
          <div className="actions"><button type="button" onClick={copyScript}>{scriptCopied ? t("reports.copied") : t("sheets.copyScript")}</button></div>
          <label className="field"><span>{t("sheets.url")}</span>
            <input type="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://script.google.com/macros/s/…/exec" value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} />
          </label>
          <div className="actions"><button type="button" className="primary" onClick={connectSheets} disabled={!sheetUrl.trim()}>{t("sheets.connect")}</button></div>
        </>
      )}
      {sheetMsg.text && <span className={"status " + (sheetMsg.kind ?? "")} role="status">{sheetMsg.text}</span>}
    </section>
  );
}
