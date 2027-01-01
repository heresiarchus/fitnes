import { useId, useState } from "react";
import { useI18n } from "../i18n";
import { andList } from "../i18n/plural";
import type { DaysMap, Settings } from "../lib/types";
import { Chevron } from "./Card";
import { asksHeight, HeightPrompt } from "./HeightPrompt";
import { useLessCard } from "./LessCard";
import { useWidgetHint } from "./WidgetHint";
import { useUsageCard } from "./Usage";
import { useYesterdayCard } from "./Yesterday";

/**
 * Small things that can wait: the unfinished yesterday, the widget, the one-time question, the finished count,
 * a question that could be asked less often. One is
 * shown as it is; several are one line that unfolds into the same cards. What can't wait (nowhere to
 * save, warning signs) isn't here and is never folded.
 */
export function Notes({ days, settings }: { days: DaysMap; settings: Settings }) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const id = useId();
  const yesterday = useYesterdayCard(days, settings), widget = useWidgetHint(settings), usage = useUsageCard(settings), less = useLessCard(days, settings);
  const cards = [
    { key: "yesterday", name: t("note.yesterday"), card: yesterday },
    { key: "widget", name: t("note.widget"), card: widget },
    { key: "height", name: t("note.height"), card: asksHeight(settings) && Object.keys(days).length > 0 && <HeightPrompt /> },
    { key: "usage", name: t("note.usage"), card: usage },
    { key: "less", name: t("note.less"), card: less },
  ].filter((x) => x.card);
  if (!cards.length) return null;
  const one = cards.length === 1;
  return (
    <div className="notes">
      {!one && (
        <button type="button" className="notes-line" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          <span>{t((["note.two", "note.three", "note.four", "note.five"] as const)[cards.length - 2], { list: andList(cards.map((x) => x.name), lang) })}</span><Chevron />
        </button>
      )}
      {(one || open) && <div className="notes-in" id={id}>{cards.map((x) => <div key={x.key}>{x.card}</div>)}</div>}
    </div>
  );
}
