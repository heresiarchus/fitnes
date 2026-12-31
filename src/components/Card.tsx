import type { ReactNode } from "react";
import { Art, type ArtName } from "./Art";

/** Thin signs that stand inside a line or a button. Things have drawings, see Art. */
const ICONS = {
  watch: "M8 3h8l1 4H7zM7 17h10l-1 4H8zM12 9v3l2 1M6 7h12v10H6z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M8 14h2M14 14h2M8 17h2",
  edit: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

interface Props {
  icon: ArtName;
  /** Whose colour it has, when the drawing is chosen by the person. */
  c?: string;
  title: ReactNode;
  /** One short line under the title. */
  sub?: ReactNode;
  /** Small chip on the right: what is done or still to do. */
  status?: { text: string; tone?: "ok" | "todo" };
  /** Collapsible card (closed unless `open`). */
  fold?: boolean;
  open?: boolean;
  children?: ReactNode;
  id?: string;
}

/** A section of the screen: drawing, title, status chip, then its content. */
export function Card({ icon, c = icon, title, sub, status, fold, open, children, id }: Props) {
  const head = (
    <div className="card-h">
      <span className="card-ic"><Art name={icon} /></span>
      <span className="card-t"><h2>{title}</h2>{sub && <small>{sub}</small>}</span>
      {status && <span className={"card-st" + (status.tone ? " " + status.tone : "")}>{status.text}</span>}
      {fold && <Chevron />}
    </div>
  );
  if (fold) {
    return (
      <section className="block fold" id={id} data-c={c}>
        <details open={open}>
          <summary>{head}</summary>
          <div className="card-b">{children}</div>
        </details>
      </section>
    );
  }
  return <section className="block" id={id} data-c={c}>{head}{children}</section>;
}

/** Marks what unfolds; turns over when it is open. */
export const Chevron = () => <svg className="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
