import { useSyncExternalStore } from "react";
import { useI18n } from "../i18n";
import { Icon } from "./Card";
import { Sheet } from "./Sheet";

interface Question { title: string; text?: string; yes: string }
let open: { q: Question; answer: (v: boolean) => void } | null = null;
const listeners = new Set<() => void>();
const show = (o: typeof open) => { open = o; listeners.forEach((l) => l()); };

/**
 * Asks before something is deleted, in the app's own window. "Back", Escape, a tap beside it
 * and "Cancel" all mean no. Only one question is open at a time.
 */
export function ask(q: Question): Promise<boolean> {
  open?.answer(false);
  return new Promise((resolve) => {
    show({
      q,
      answer: (v) => {
        show(null);
        // The window takes its history step back out first; whatever follows may navigate.
        setTimeout(() => resolve(v), 60);
      },
    });
  });
}

/** Draws the open question; placed once, above everything else. */
export function AskHost() {
  const { t } = useI18n();
  const o = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => open);
  if (!o) return null;
  return (
    <Sheet title={o.q.title} icon={<Icon name="pain" />} onClose={() => o.answer(false)}>
      {o.q.text && <p className="yd-left">{o.q.text}</p>}
      <button type="button" className="danger" onClick={() => o.answer(true)}>{o.q.yes}</button>
      <button type="button" onClick={() => o.answer(false)}>{t("common.cancel")}</button>
    </Sheet>
  );
}
