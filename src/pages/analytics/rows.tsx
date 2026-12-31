import type { ReactNode } from "react";
import { Head } from "../../components/Head";
import { useI18n } from "../../i18n";

type Tone = "good" | "bad" | undefined;
export function Row({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  // Long text values (e.g. "ходьба до Києва") go on their own line instead of squeezing the label.
  const long = typeof value === "string" && value.length > 14;
  return <div className={"mrow" + (tone ? " " + tone : "") + (long ? " long" : "")}><span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}</div>;
}
export function Sec({ title, help, children }: { title: string; help?: ReactNode; children: ReactNode }) {
  return <section className="block"><Head title={title} help={help} /><div className="mrows">{children}</div></section>;
}

/** Links that showed nothing (or have too few days yet), gathered into one line each instead of a row apiece. */
export interface Bag { none: string[]; few: string[] }
export const bag = (): Bag => ({ none: [], few: [] });
export function Quiet({ b }: { b: Bag }) {
  const { t } = useI18n();
  return (
    <>
      {b.none.length > 0 && <div className="mrow quiet"><span>{t("more.quiet")}</span><small>{b.none.join(" · ")}</small></div>}
      {b.few.length > 0 && <div className="mrow quiet"><span>{t("more.quietFew")}</span><small>{b.few.join(" · ")}</small></div>}
    </>
  );
}

export function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className={"mtile" + (tone ? " " + tone : "")}>
      <span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}
    </div>
  );
}
