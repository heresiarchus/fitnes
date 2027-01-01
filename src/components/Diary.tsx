import { useState } from "react";
import { deleteItem, newId, saveItem } from "../db";
import { useI18n } from "../i18n";
import { ddmm, parseIso } from "../lib/date";
import { type DiaryDraft, getDraft, putDraft } from "../lib/draft";
import { fmt, monthName } from "../lib/format";
import { GOOD } from "../lib/memory";
import type { DiaryItem } from "../lib/types";
import { ask } from "./Ask";
import { ChipScale } from "./ChipScale";

const SCALE = Array.from({ length: 11 }, (_, i) => i);

/** 0–10 in one tap; no preset value, so an entry never gets a rating nobody chose. */
function RatingChips({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { t } = useI18n();
  return (
    <div className="rate-chips">
      <span className="sub-h">{t("diary.rating")}</span>
      <ChipScale value={value == null ? "" : String(value)} onChange={(v) => onChange(v === "" ? null : Number(v))} values={SCALE} label={t("diary.rating")} clearable={false} />
    </div>
  );
}

/** Adds one diary entry: what happened and how good it was (0–10). */
export function DiaryAdd({ date, compact = false, initial = "", focus }: { date: string; compact?: boolean; initial?: string; /** Ready to write at once. */ focus?: boolean }) {
  const { t } = useI18n();
  // Written but not added yet: it waits here for this day, whatever happens to the page.
  const [draft, setDraft] = useState<DiaryDraft>(() => getDraft(date) ?? { text: initial, rating: null, share: true });
  const { text, rating, share } = draft;
  const edit = (part: Partial<DiaryDraft>) => { const next = { ...draft, ...part }; setDraft(next); putDraft(date, next); };
  const [done, setDone] = useState(false);
  const ready = !!text.trim() && rating != null;

  async function add() {
    const event = text.trim();
    if (!event || rating == null) return;
    const now = new Date().toISOString();
    await saveItem({ id: newId("diary"), kind: "diary", date, event, rating, share, createdAt: now, updatedAt: now });
    setDraft({ text: "", rating: null, share: true }); putDraft(date, null); setDone(true);
    setTimeout(() => setDone(false), 2000);
  }

  return (
    <div className="ctx">
      <textarea autoFocus={focus} className={compact ? "short" : ""} maxLength={500} value={text} placeholder={t("diary.eventPh")} aria-label={t("diary.event")}
        onChange={(e) => edit({ text: e.target.value })} />
      <RatingChips value={rating} onChange={(v) => edit({ rating: v })} />
      <div className="pill-row between">
        <label className="share-toggle"><input type="checkbox" checked={share} onChange={(e) => edit({ share: e.target.checked })} />{t("diary.share")}</label>
        <button type="button" className="primary compact" disabled={!ready} onClick={add}>{done ? "✓" : t("diary.add")}</button>
      </div>
      {!!text.trim() && <p className="status">{t(rating == null ? "diary.needRating" : "diary.notAdded")}</p>}
    </div>
  );
}

/** Edits one entry in place: text, rating, whether Claude sees it and whether a good one may come back; delete lives here too. */
function DiaryEdit({ entry, onClose }: { entry: DiaryItem; onClose: () => void }) {
  const { t } = useI18n();
  const [text, setText] = useState(entry.event);
  const [rating, setRating] = useState<number | null>(entry.rating ?? null);
  const [share, setShare] = useState(entry.share);
  const [back, setBack] = useState(!entry.quiet);

  async function save() {
    const event = text.trim();
    if (!event) return;
    await saveItem({ ...entry, event, rating: rating ?? undefined, share, quiet: back ? undefined : true, updatedAt: new Date().toISOString() });
    onClose();
  }

  return (
    <div className="dedit">
      <textarea maxLength={500} value={text} aria-label={t("diary.event")} onChange={(e) => setText(e.target.value)} autoFocus />
      <RatingChips value={rating} onChange={setRating} />
      <label className="share-toggle"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />{t("diary.share")}</label>
      {(entry.quiet || (rating ?? 0) >= GOOD) && <label className="share-toggle"><input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} />{t("diary.back")}</label>}
      <div className="dedit-actions">
        <button type="button" className="danger-text" onClick={() => void ask({ title: t("diary.deleteConfirm"), text: entry.event, yes: t("common.delete") }).then((ok) => { if (ok) void deleteItem(entry).then(onClose); })}>{t("common.delete")}</button>
        <button type="button" className="compact" onClick={onClose}>{t("common.cancel")}</button>
        <button type="button" className="compact primary" disabled={!text.trim()} onClick={save}>{t("diary.saveEdit")}</button>
      </div>
    </div>
  );
}

const sortEntries = (a: DiaryItem, b: DiaryItem) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);

function Entries({ list, editing, setEditing }: { list: DiaryItem[]; editing: string | null; setEditing: (id: string | null) => void }) {
  const { t } = useI18n();
  return (
    <>
      {list.map((e) => editing === e.id ? <DiaryEdit key={e.id} entry={e} onClose={() => setEditing(null)} /> : (
        <button type="button" className="dentry" key={e.id} onClick={() => setEditing(e.id)} aria-label={`${e.event} — ${t("diary.edit")}`}>
          <span className="score">{e.rating ?? "—"}</span>
          <span className="dtext">
            <span className="dev">{e.event}</span>
            {e.feeling && <small>{e.feeling}</small>}
            {!e.share && <span className="badge-hidden">{t("diary.hidden")}</span>}
          </span>
        </button>
      ))}
    </>
  );
}

/** Groups by day; tap an entry to edit it. */
function Days({ list, editing, setEditing, showDate }: { list: DiaryItem[]; editing: string | null; setEditing: (id: string | null) => void; showDate: boolean }) {
  const { lang } = useI18n();
  const groups = new Map<string, DiaryItem[]>();
  for (const e of list) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);
  return (
    <>
      {[...groups].map(([date, l]) => (
        <div className="dgroup" key={date}>
          {showDate && <h3>{parseIso(date).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short", day: "numeric", month: "long" })}</h3>}
          <Entries list={l} editing={editing} setEditing={setEditing} />
        </div>
      ))}
    </>
  );
}

/**
 * Entries newest first. With dates shown, they are grouped by month: the newest month is open,
 * older ones fold into one line with the count and the average rating (and are only rendered when opened).
 */
export function DiaryList({ entries, showDate = true }: { entries: DiaryItem[]; showDate?: boolean }) {
  const { t, lang } = useI18n();
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = [...entries].sort(sortEntries);
  const months = new Map<string, DiaryItem[]>();
  for (const e of sorted) months.set(e.date.slice(0, 7), [...(months.get(e.date.slice(0, 7)) ?? []), e]);
  const [open, setOpen] = useState<Set<string>>(() => new Set([sorted[0]?.date.slice(0, 7) ?? ""]));
  if (!sorted.length) return null;
  if (!showDate) return <div className="dgroup"><Entries list={sorted} editing={editing} setEditing={setEditing} /></div>;
  const thisYear = String(new Date().getFullYear());
  const toggle = (m: string) => setOpen((s) => { const n = new Set(s); if (n.has(m)) n.delete(m); else n.add(m); return n; });
  return (
    <div className="dmonths">
      {[...months].map(([m, list]) => {
        const rated = list.map((e) => e.rating).filter((r): r is number => r != null);
        const avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
        const isOpen = open.has(m);
        // "Грудень" this year, "Листопад 2025" before it (without the "р." Ukrainian dates add).
        const name = m.slice(0, 4) === thisYear ? monthName(m + "-01", lang).replace(/\s*\d{4}.*$/, "") : monthName(m + "-01", lang).replace(/\s*р\.$/, "");
        return (
          <section className={"dmonth" + (isOpen ? " open" : "")} key={m}>
            <button type="button" className="dmonth-head" aria-expanded={isOpen} onClick={() => toggle(m)}>
              <b>{name.charAt(0).toUpperCase() + name.slice(1)}</b>
              <small>{t("diary.monthSum", { n: list.length })}{avg != null ? ` · ${t("diary.avg", { v: fmt(avg, lang) })}` : ""}</small>
              <span className="chev" aria-hidden="true">›</span>
            </button>
            {isOpen && <Days list={list} editing={editing} setEditing={setEditing} showDate />}
          </section>
        );
      })}
    </div>
  );
}

/** Plain-text report: dates, and under each date the events with their ratings. */
export function diaryReport(entries: DiaryItem[], from: string, to: string): string {
  const inRange = entries.filter((e) => e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const groups = new Map<string, DiaryItem[]>();
  for (const e of inRange) groups.set(e.date, [...(groups.get(e.date) ?? []), e]);
  return [...groups].map(([date, list]) =>
    `${ddmm(date)}.${date.slice(0, 4)}\n` + list.map((e) => `• ${e.event}${e.rating != null ? ` — ${e.rating}/10` : ""}${e.feeling ? ` (${e.feeling})` : ""}`).join("\n"),
  ).join("\n\n");
}
