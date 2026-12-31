import { useMemo, useState } from "react";
import { useToday } from "../clock";
import { updateSettings, useItems } from "../db";
import { useI18n } from "../i18n";
import { ddmm } from "../lib/date";
import type { Lang, Settings, UsageItem } from "../lib/types";
import { type Line, pageList, pageName, sumUsage, thingName, unopened, USAGE_DAYS, usageReport, usageSpan } from "../lib/usage";
import { eraseUsage, usageTurned, write } from "../usage";
import { Art } from "./Art";
import { ask } from "./Ask";
import { Head } from "./Head";

const full = (d: string, lang: Lang) => (lang === "uk" ? ddmm(d) : ddmm(d).replace(".", "/")) + "." + d.slice(0, 4);

/** The button that puts the whole count on the clipboard, and what it says after. */
function useCopy(items: UsageItem[]) {
  const { t } = useI18n(), today = useToday();
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard.writeText(usageReport(items, t, today)).then(() => setCopied(true), () => setCopied(false));
  return { copied, copy };
}

/** Settings → Data: how far the hundred days are, what they show so far, and the ways to copy, stop and erase them. */
export function UsageBlock({ settings }: { settings: Settings }) {
  const { t, lang } = useI18n(), today = useToday();
  const stored = useItems("usage"), items = useMemo(() => stored ?? [], [stored]);
  const { copied, copy } = useCopy(items);
  const [erased, setErased] = useState(false);
  const span = usageSpan(items, today), sum = useMemo(() => sumUsage(items), [items]);
  const off = settings.usage === "off", most = [...sum.pages].filter((p) => p.seconds >= 60).sort((a, b) => b.seconds - a.seconds).slice(0, 3);
  const taps = sum.taps.filter((l) => l.page).slice(0, 3), never = unopened(sum).filter((p) => !p.startsWith("/settings"));
  // An answer is told apart by what it was about.
  const named = (l: Line) => (l.what === "use.answer" && l.part ? `${thingName(l.part, t)}: ${thingName(l.what, t)}` : thingName(l.what, t));
  const state = off ? (span ? t("use.offKept", { n: sum.days }) : t("use.off")) : !span ? t("use.soon") : span.done ? t("use.done", { all: USAGE_DAYS, from: full(span.from, lang), till: full(span.till, lang) }) : t("use.day", { day: span.day, all: USAGE_DAYS, till: full(span.till, lang) });
  const turn = async () => { await write(); await updateSettings({ usage: off ? undefined : "off" }); await usageTurned(); };
  const erase = async () => {
    if (!(await ask({ title: t("use.eraseAsk"), text: t("use.eraseText"), yes: t("use.erase") }))) return;
    await eraseUsage();
    await updateSettings({ usageSeen: undefined });
    setErased(true);
  };
  return (
    <section className="block">
      <Head title={t("use.title")} help={t("use.help")} sub={state} />
      {span && <div className="use-way" aria-hidden="true"><i style={{ width: `${span.day}%` }} /></div>}
      {span && !erased && (
        <div className="mrows">
          {most.length > 0 && <div className="mrow quiet"><span>{t("use.most")}</span><small>{most.map((p) => `${pageName(p.page, t)}, ${Math.round(p.seconds / 60)} ${t("common.min")}`).join("; ")}</small></div>}
          {taps.length > 0 && <div className="mrow quiet"><span>{t("use.often")}</span><small>{taps.map((l) => `${named(l)} (${l.n})`).join("; ")}</small></div>}
          {never.length > 0 && <div className="mrow quiet"><span>{t("use.never")}</span><small>{pageList(never, t)}</small></div>}
        </div>
      )}
      {erased && <p className="status ok" role="status">{t("use.erased")}</p>}
      {span && !erased && <button type="button" className="primary" onClick={copy}>{t(copied ? "use.copied" : "use.copy")}</button>}
      <div className="actions">
        {!span?.done && <button type="button" onClick={() => void turn()}>{t(off ? "use.go" : "use.stop")}</button>}
        {span && <button type="button" onClick={() => void erase()}>{t("use.erase")}</button>}
      </div>
    </section>
  );
}

/** On Overview once the hundred days are over, until it is closed; null before that. */
export function useUsageCard(settings: Settings) {
  const { t } = useI18n(), today = useToday();
  const items = useItems("usage") ?? [];
  const { copied, copy } = useCopy(items);
  const span = usageSpan(items, today);
  if (!span?.done || settings.usageSeen === span.from) return null;
  return (
    <section className="block" aria-label={t("use.ready")}>
      <div className="head-row"><span className="head-line"><span className="card-ic"><Art name="table" /></span><h2>{t("use.ready")}</h2></span></div>
      <p className="status" style={{ margin: 0 }}>{t("use.readyText")}</p>
      <button type="button" className="primary" onClick={copy}>{t(copied ? "use.copied" : "use.copy")}</button>
      <button type="button" onClick={() => void updateSettings({ usageSeen: span.from })}>{t("use.close")}</button>
    </section>
  );
}
