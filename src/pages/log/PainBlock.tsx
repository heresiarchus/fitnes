import { Fragment } from "react";
import { Card } from "../../components/Card";
import { ChipScale } from "../../components/ChipScale";
import { type MessageKey, useI18n } from "../../i18n";
import type { DayFormState } from "../../lib/dayForm";
import { type Flag, FLAGS, HEART_FLAGS, PAIN_AREAS, type PainArea } from "../../lib/types";
import type { FormProps } from "./common";

const PAIN = Array.from({ length: 11 }, (_, i) => i);

/** Whether anything about pain is written down. */
export const hasPain = (f: DayFormState) => PAIN_AREAS.some((a) => f.pain[a] !== "") || f.flags.length > 0 || f.nightEpisode === "yes";

/** Pain by places, what was off, and what to do about the dangerous ones. */
export function PainBlock({ f, setF, set }: FormProps) {
  const { t } = useI18n();
  const setPain = (a: PainArea, v: string) => setF((p) => ({ ...p, pain: { ...p.pain, [a]: v } }));
  const toggleFlag = (fl: Flag) => setF((p) => {
    const off = p.flags.includes(fl);
    // The night episode is asked under palpitations: unticking them drops it too.
    const night = fl === "palp" && off ? { nightEpisode: "" as const, episodeNote: "" } : {};
    return { ...p, ok: false, ...night, flags: off ? p.flags.filter((x) => x !== fl) : [...p.flags, fl] };
  });
  const heart = HEART_FLAGS.some((x) => f.flags.includes(x));
  const foot = f.flags.includes("foot");

  return (
    <Card icon="pain" title={t("form.body")}>
      {PAIN_AREAS.map((a) => (
        <div className="field" key={a}>
          <span>{t(`form.pain.${a}` as MessageKey)}</span>
          <ChipScale value={f.pain[a]} onChange={(v) => setPain(a, v)} values={PAIN} label={t(`form.pain.${a}` as MessageKey)} />
        </div>
      ))}
      <div className="checks">
        {FLAGS.map((fl) => (
          <Fragment key={fl}>
            <label><input type="checkbox" checked={f.flags.includes(fl)} onChange={() => toggleFlag(fl)} /> {t(`form.flag.${fl}` as MessageKey)}</label>
            {fl === "palp" && f.flags.includes("palp") && (
              <div className="sub-checks">
                <label><input type="checkbox" checked={f.nightEpisode === "yes"} onChange={() => setF((p) => ({ ...p, nightEpisode: p.nightEpisode === "yes" ? "" : "yes", episodeNote: p.nightEpisode === "yes" ? "" : p.episodeNote }))} /> {t("form.flag.palpNight")}</label>
                {f.nightEpisode === "yes" && (
                  <input type="text" maxLength={200} placeholder={t("ctx.episodeNote")} aria-label={t("ctx.episodeNote")} value={f.episodeNote} onChange={(e) => set("episodeNote", e.target.value)} />
                )}
              </div>
            )}
          </Fragment>
        ))}
      </div>
      {heart && <div className="alert" role="alert"><b>{t("form.alertHeartTitle")}</b> {t("form.alertHeart")}</div>}
      {foot && <div className="alert" role="alert"><b>{t("form.alertFootTitle")}</b> {t("form.alertFoot")}</div>}
    </Card>
  );
}
