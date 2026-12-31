import { type ReactNode, useId, useState } from "react";
import { Art, type ArtName } from "./Art";

interface Props {
  title: ReactNode;
  /** A drawing before a card title (h2 only). */
  icon?: ArtName;
  /** Explanation behind the title: the name has a dotted line under it, and a tap on it opens this. */
  help?: ReactNode;
  /** Words for a button of its own instead (e.g. "How to connect"). */
  helpLabel?: string;
  /** A short always-visible line under the title (preferred over hidden help). */
  sub?: ReactNode;
  /** Extra content on the right side of the heading row. */
  right?: ReactNode;
  as?: "h1" | "h2" | "label";
}

/** Heading with optional help text that stays hidden until asked for. */
export function Head({ title, icon, help, helpLabel, right, sub, as = "h2" }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const act = { type: "button" as const, "aria-expanded": open, "aria-controls": id, onClick: () => setOpen(!open) };
  const name = help && !helpLabel ? <button {...act} className="help-name">{title}</button> : title;
  const btn = help && helpLabel ? <button {...act} className="help-link">{helpLabel}</button> : null;
  const panel = help && open ? <div className="help-text" id={id}>{help}</div> : null;

  if (as === "label") {
    return (
      <>
        {title && <span className="label-line">{name}</span>}
        {btn}
        {sub && <small className="head-sub">{sub}</small>}
        {panel}
      </>
    );
  }
  return (
    <>
      <div className="head-row">
        <span className="head-line">{icon && <span className="card-ic"><Art name={icon} /></span>}{as === "h1" ? <h1>{name}</h1> : <h2>{name}</h2>}</span>
        {right}
      </div>
      {sub && <small className="head-sub">{sub}</small>}
      {btn}
      {panel}
    </>
  );
}
