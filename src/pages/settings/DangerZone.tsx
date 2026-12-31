import { deleteRecords, useItems, type WipeChoice } from "../../db";
import { useI18n } from "../../i18n";
import type { Settings } from "../../lib/types";
import { useKept } from "./common";

const NOTHING: WipeChoice = { days: false, diary: false, watch: false };

/** Deleting the records. It asks for a typed word, not a tap. */
export function DangerZone({ count, settings }: { /** Days with a record. */ count: number; settings: Settings }) {
  const { t } = useI18n();
  // null = closed.
  const [wipe, setWipe] = useKept<string | null>("data.wipe", null);
  const [wiped, setWiped] = useKept("data.wiped", "");
  const [wipeWhat, setWipeWhat] = useKept<WipeChoice>("data.what", NOTHING);
  const diaryCount = useItems("diary")?.length ?? 0;
  const watchCount = (useItems("workout")?.length ?? 0) + (useItems("hmonth")?.length ?? 0);
  const wipeCounts: Record<keyof WipeChoice, number> = { days: count, diary: diaryCount, watch: watchCount };
  const wipeList = (["days", "diary", "watch"] as const).filter((k) => wipeWhat[k] && wipeCounts[k]);
  const wipeNames = wipeList.map((k) => t(`danger.name.${k}`)).join(", ");

  async function clearAll() {
    if (!wipeList.length) return;
    const text = t("settings.cleared", { list: wipeNames });
    await deleteRecords(wipeWhat);
    setWipe(null);
    setWipeWhat(NOTHING);
    setWiped(text);
  }

  return (
    <section className="block danger-zone">
      <h2>{t("danger.title")}</h2>
      <p className="status" style={{ margin: 0 }}>{t("danger.sub")}</p>
      {wipe == null && wiped && <p className="status ok" role="status">{wiped}</p>}
      {wipe == null ? (
        <button type="button" className="danger" onClick={() => { setWiped(""); setWipe(""); }} disabled={!count && !diaryCount && !watchCount}>{t("settings.clear")}</button>
      ) : (
        <>
          <div className="checks">
            {(["days", "diary", "watch"] as const).map((k) => (
              <label key={k}><input type="checkbox" checked={wipeWhat[k]} disabled={!wipeCounts[k]} onChange={(e) => setWipeWhat({ ...wipeWhat, [k]: e.target.checked })} /> {t(`danger.what.${k}`)} — {wipeCounts[k]}</label>
            ))}
          </div>
          {settings.healthLinked && (wipeWhat.days || wipeWhat.watch) && <p className="status" style={{ margin: 0 }}>{t("danger.watchBack")}</p>}
          <label className="field"><span>{t("danger.type", { w: t("danger.word") })}</span>
            <input value={wipe} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setWipe(e.target.value)} />
          </label>
          <div className="actions">
            <button type="button" onClick={() => setWipe(null)}>{t("common.cancel")}</button>
            <button type="button" className="danger" disabled={!wipeList.length || wipe.trim().toLowerCase() !== t("danger.word")} onClick={clearAll}>{wipeList.length ? t("danger.confirm", { list: wipeNames }) : t("danger.pick")}</button>
          </div>
        </>
      )}
    </section>
  );
}
