import { useRef } from "react";
import { Head } from "../../components/Head";
import { liveDays, liveItems, normalizeSettings, saveDays, saveItems, updateSettings } from "../../db";
import { useI18n } from "../../i18n";
import { makeBackup, parseBackup } from "../../lib/backup";
import { iso } from "../../lib/date";
import { downloadFile } from "../../lib/download";
import { parseHistory } from "../../lib/history";
import type { DaysMap, Phase, Settings } from "../../lib/types";
import { type Status, useKept } from "./common";

/** The backup, there and back, and tables of earlier trackers. */
export function Files({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null), histRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useKept<Status>("data.files", { text: "" });

  async function exportJson() {
    downloadFile(`fitnes-backup-${iso(new Date())}.json`, JSON.stringify(makeBackup(await liveDays(), settings, await liveItems()), null, 2), "application/json");
  }

  async function importJson(file: File) {
    try {
      const { days: imported, items, settings: s, version } = parseBackup(await file.text());
      const now = new Date().toISOString();
      // Imported records become the newest version, so sync pushes them.
      await saveDays(imported.map((d) => ({ ...d, updatedAt: now })));
      await saveItems(items.map((i) => ({ ...i, updatedAt: now })));
      if (s && version > 0) {
        // This app's own file: every setting comes back, except whether this phone has the watch connected.
        const { healthLinked: _h, updatedAt: _u, summarySeen: _s, ...rest } = s;
        const full = normalizeSettings(rest);
        await updateSettings(Object.fromEntries((Object.keys(rest) as (keyof typeof rest)[]).map((k) => [k, full[k]])) as Partial<Settings>);
      } else if (s) {
        const patch: Partial<Settings> = {};
        if (s.phase && ["1", "2", "3"].includes(String(s.phase))) patch.phase = String(s.phase) as Phase;
        if (typeof s.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.startDate)) patch.startDate = s.startDate;
        if (s.stepGoal === null || typeof s.stepGoal === "number") patch.stepGoal = s.stepGoal;
        await updateSettings(patch);
      }
      setStatus({ text: t("settings.imported", { n: imported.length, m: items.length }), kind: "ok" });
    } catch (e) {
      setStatus({ text: t("settings.importError", { e: (e as Error).message }), kind: "err" });
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function importHistory(files: FileList) {
    let w = 0, m = 0, bad = 0;
    let current = days;
    for (const file of Array.from(files)) {
      try {
        const r = parseHistory(await file.text(), current);
        await saveDays(r.days);
        await saveItems(r.months);
        current = { ...current, ...Object.fromEntries(r.days.map((d) => [d.date, d])) };
        w += r.days.length; m += r.months.length;
      } catch { bad += 1; }
    }
    if (histRef.current) histRef.current.value = "";
    setStatus(bad && !w && !m ? { text: t("hist.importError"), kind: "err" } : { text: t("hist.imported", { w, m }), kind: "ok" });
  }

  return (
    <section className="block">
      <Head title={t("data.files")} help={t("h.data.files")} sub={t("settings.count", { n: Object.keys(days).length })} />
      <div className="actions">
        <button type="button" onClick={exportJson}>{t("settings.backup")}</button>
        <button type="button" onClick={() => fileRef.current?.click()}>{t("settings.import")}</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importJson(e.target.files[0])} />
        <button type="button" onClick={() => histRef.current?.click()}>{t("hist.import")}</button>
        <input ref={histRef} type="file" accept=".csv,text/csv,text/comma-separated-values" multiple hidden onChange={(e) => e.target.files?.length && importHistory(e.target.files)} />
      </div>
      {status.text && <p className={"status " + (status.kind ?? "")} role="status">{status.text}</p>}
    </section>
  );
}
