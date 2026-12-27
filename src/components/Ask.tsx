import { useSyncExternalStore } from "react";
import { useI18n } from "../i18n";
import { APK_URL } from "../native";
import { Icon } from "./Card";
import { Sheet } from "./Sheet";

interface Question { title: string; text?: string; yes: string }
/** Things only to be told, from places that have no texts of their own. */
type Notice = "old" | "save" | "print";
let open: { q: Question | Notice; answer: (v: boolean) => void } | null = null;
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

/** Says why something asked for can't be done here. */
export function tell(what: Notice): void {
  open?.answer(false);
  show({ q: what, answer: () => show(null) });
}

/** Draws the open question; placed once, above everything else. */
export function AskHost() {
  const { t } = useI18n();
  const o = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => open);
  if (!o) return null;
  if (typeof o.q === "string") {
    return (
      <Sheet title={t(`tell.${o.q}` as const)} icon={<Icon name="more" />} onClose={() => o.answer(false)}>
        <p className="yd-left">{t(`tell.${o.q}.text` as const)}</p>
        {o.q === "old" && <a className="btn primary block" href={APK_URL}>{t("remind.getApk")}</a>}
        <button type="button" onClick={() => o.answer(false)}>{t("tell.ok")}</button>
      </Sheet>
    );
  }
  return (
    <Sheet title={o.q.title} icon={<Icon name="pain" />} onClose={() => o.answer(false)}>
      {o.q.text && <p className="yd-left">{o.q.text}</p>}
      <button type="button" className="danger" onClick={() => o.answer(true)}>{o.q.yes}</button>
      <button type="button" onClick={() => o.answer(false)}>{t("common.cancel")}</button>
    </Sheet>
  );
}
