import { useId, useState } from "react";
import { type MessageKey, useI18n } from "../i18n";
import { Art, type ArtName, OWN_ART } from "./Art";
import { Chevron } from "./Card";

/** The drawing of something the person made: the one it has, and on a tap the whole set to choose from. */
export function ArtPick({ value, onChange }: { value: ArtName; onChange: (name: ArtName) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="field"><span>{t("own.art")}</span>
      <button type="button" className="art-now" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Art name={value} /><span>{t(`art.${value}` as MessageKey)}</span><Chevron /></button>
      {open && (
        <div className="art-set" id={id} role="radiogroup" aria-label={t("own.art")}>
          {OWN_ART.map((name) => <button key={name} type="button" role="radio" aria-checked={name === value} aria-label={t(`art.${name}` as MessageKey)} onClick={() => { onChange(name); setOpen(false); }}><Art name={name} /></button>)}
        </div>
      )}
    </div>
  );
}
