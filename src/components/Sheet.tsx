import { type ReactNode, useEffect, useId, useRef } from "react";
import { SheetBars } from "../look";

/**
 * A window that slides up from the bottom. It closes with its own buttons, a tap beside it,
 * Escape, or the phone's "back" (which would otherwise leave the page behind it).
 */
export function Sheet({ title, sub, icon, onClose, children }: { title: string; sub?: ReactNode; icon?: ReactNode; onClose: () => void; children?: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    const onBack = () => close.current();
    let pushed = false;
    // An own history step for "back" to take. The router's state is kept, so it sees no navigation.
    const timer = setTimeout(() => {
      history.pushState({ ...(history.state as object | null), sheet: true }, "");
      pushed = true;
      window.addEventListener("popstate", onBack);
    }, 0);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("popstate", onBack);
      // Closed with a button: take the step back out. After a navigation it is already replaced.
      if (pushed && (history.state as { sheet?: boolean } | null)?.sheet) history.back();
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className="due-screen" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <SheetBars />
      <div className="due-sheet ask" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={box}>
        <div className="due-top">
          {icon && <span className="card-ic">{icon}</span>}
          <div><h2 id={id}>{title}</h2>{sub && <p>{sub}</p>}</div>
        </div>
        {children}
      </div>
    </div>
  );
}
