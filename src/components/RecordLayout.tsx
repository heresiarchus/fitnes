import { useState } from "react";
import { Link } from "react-router-dom";
import { liveDays, newId, updateSettings } from "../db";
import { type MessageKey, type TFn, useI18n } from "../i18n";
import { iso } from "../lib/date";
import { type Block, blocksOf, changedLayout, habitField, moved, NEVER_ASKED, toGoogle, useOf, usualLayout, withGoogle, withoutBlock, withoutOwn } from "../lib/layout";
import { DAY_TYPES, type FieldId, type FieldRule, type Habit, type Lang, type Settings } from "../lib/types";
import { ask } from "./Ask";
import { Chevron } from "./Card";
import { HabitEditor } from "./HabitEditor";
import { Head } from "./Head";
import { WEEK, weekday, WeekDays } from "./WeekDays";

const fieldTitle = (s: Settings, id: FieldId, t: TFn) => (id.startsWith("habit:") ? s.habits.find((h) => habitField(h) === id)?.title || t("habit.name") : t(`lay.f.${id}` as MessageKey));

const blockTitle = (b: Block, t: TFn) => b.title ?? t(`lay.b.${b.id}` as MessageKey);
/** Where own fields can be: the other blocks are about one thing each, and some of them the watch fills in. */
const takesOwn = (b: Block) => b.title != null || b.id === "evening";

/** "обов'язково · пн, чт", "за бажанням", "сховано": the field's rule in a few words. */
function ruleText(s: Settings, id: FieldId, t: TFn, lang: Lang): string {
  const use = useOf(s, id), r = s.layout?.[id];
  if (use === "off") return t("lay.off");
  if (use === "opt") return t(NEVER_ASKED.has(id) ? "lay.shown" : "lay.opt");
  const when = r?.types?.length ? r.types.map((k) => t(`ctx.dayType.${k}` as MessageKey)).join(", ") : r?.days?.length ? WEEK.filter((d) => r.days!.includes(d)).map((d) => weekday(d, lang)).join(", ") : "";
  return t("lay.req") + (when ? ` · ${when}` : "");
}

/** Made by the person, so it can be deleted too; what came with the app can only be put away. */
export const isOwn = (h: Habit) => /^(habit|own)-/.test(h.id);

/** What the day's record is made of: every field with its place, when it is asked for, and whether the Google table gets it. */
export function RecordLayout({ settings }: { settings: Settings }) {
  const { t, lang } = useI18n();
  const blocks = blocksOf(settings), today = iso(new Date());
  const places = blocks.filter((b) => b.id === "habits" || takesOwn(b)).map((b) => ({ id: b.id, title: blockTitle(b, t) }));
  /** The field whose question is being changed, the block a new field is being made for, the block being named. */
  const [editing, setEditing] = useState<FieldId | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  /** Just made: its card is open, to say at once whether it is asked for and goes to the table. */
  const [fresh, setFresh] = useState<FieldId | null>(null);

  /** Changes one field's rule, starting from what is stored now. */
  const change = (id: FieldId, f: (r: FieldRule | undefined) => FieldRule) => void updateSettings((s) => ({ layout: { ...s.layout, [id]: Object.fromEntries(Object.entries(f(s.layout?.[id])).filter(([, v]) => v !== undefined)) as FieldRule } }));
  function use(id: FieldId, to: "req" | "opt" | "off") {
    if (!id.startsWith("habit:")) return change(id, (r) => ({ ...r, use: to }));
    // A habit is put away with its own switch, the one on the habits' page.
    void updateSettings((s) => ({
      habits: s.habits.map((h) => (habitField(h) === id ? { ...h, enabled: to !== "off", ...(to !== "off" && !h.enabled ? { activeFrom: h.activeFrom ?? today } : {}) } : h)),
      ...(to === "off" ? {} : { layout: { ...s.layout, [id]: { ...s.layout?.[id], use: to } } }),
    }));
  }
  const move = (id: string, by: -1 | 1) => void updateSettings((s) => moved(s, id, by) ?? {});
  async function reset() {
    if (await ask({ title: t("lay.resetQ"), text: t("lay.resetText"), yes: t("lay.reset") })) void updateSettings((s) => usualLayout(s, today));
  }
  function add(h: Habit) {
    void updateSettings((s) => ({ habits: [...s.habits, h] }));
    setAdding(null);
    setFresh(habitField(h));
  }
  /** Whether it is asked at all is decided beside the editor, so what is stored about that stays. */
  const save = (h: Habit) => { setEditing(null); void updateSettings((s) => ({ habits: s.habits.map((x) => (x.id === h.id ? { ...h, enabled: x.enabled, activeFrom: x.activeFrom } : x)) })); };
  const drop = async (id: string) => { const days = await liveDays(); setEditing(null); void updateSettings((s) => withoutOwn(s, id, days)); };
  function name(id: string, title: string) {
    setNaming(null);
    void updateSettings((s) => ({ blocks: id === "new" ? [...(s.blocks ?? []), { id: newId("own"), title }] : s.blocks?.map((b) => (b.id === id ? { ...b, title } : b)) }));
  }
  async function dropBlock(b: Block) {
    if (!b.fields.length || (await ask({ title: t("own.blockDeleteQ", { b: b.title! }), text: t("own.blockDeleteText"), yes: t("common.delete") }))) void updateSettings((s) => withoutBlock(s, b.id));
  }

  const arrows = (id: string, name: string, first: boolean, last: boolean) => (
    <span className="lay-move">
      <button type="button" aria-label={`${name}: ${t("lay.up")}`} disabled={first} onClick={() => move(id, -1)}>↑</button>
      <button type="button" aria-label={`${name}: ${t("lay.down")}`} disabled={last} onClick={() => move(id, 1)}>↓</button>
    </span>
  );

  const field = (id: FieldId, i: number, n: number) => {
    const name = fieldTitle(settings, id, t), now = useOf(settings, id), r = settings.layout?.[id], google = toGoogle(r);
    const when = r?.types ? "types" : r?.days ? "days" : "daily";
    const uses = NEVER_ASKED.has(id) ? (["opt", "off"] as const) : (["req", "opt", "off"] as const);
    const own = id.startsWith("habit:") ? settings.habits.find((h) => habitField(h) === id) : undefined;
    const toggle = <T,>(list: T[] | undefined, x: T) => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list ?? []), x]);
    return (
      <details className={"ex-card lay-f" + (now === "off" ? " off" : "")} key={id} open={fresh === id || undefined}>
        <summary>
          <span className="ex-name"><b>{name}</b><small>{ruleText(settings, id, t, lang)}{google ? "" : ` · ${t("lay.noGoogle")}`}</small></span>
          <Chevron />
        </summary>
        <div className="lay-body">
          <div className="seg full" role="radiogroup" aria-label={name}>
            {uses.map((u) => <button key={u} type="button" role="radio" aria-checked={now === u} className={now === u ? "on" : ""} onClick={() => use(id, u)}>{t(u === "opt" && NEVER_ASKED.has(id) ? "lay.show" : `lay.${u}` as MessageKey)}</button>)}
          </div>
          {now === "req" && (
            <div className="field"><span>{t("lay.when")}</span>
              <div className="seg full" role="radiogroup" aria-label={`${name}: ${t("lay.when")}`}>
                {(id === "dayType" ? (["daily", "days"] as const) : (["daily", "days", "types"] as const)).map((w) => <button key={w} type="button" role="radio" aria-checked={when === w} className={when === w ? "on" : ""} onClick={() => when !== w && change(id, (x) => ({ ...x, days: w === "days" ? [] : undefined, types: w === "types" ? [] : undefined }))}>{t(`lay.when.${w}` as MessageKey)}</button>)}
              </div>
              {when === "days" && <WeekDays on={r?.days} onToggle={(d) => change(id, (x) => ({ ...x, days: toggle(x?.days, d) }))} />}
              {when === "types" && <div className="pill-row">{DAY_TYPES.map((k) => <button key={k} type="button" className={"pill" + (r?.types?.includes(k) ? " on" : "")} aria-pressed={!!r?.types?.includes(k)} onClick={() => change(id, (x) => ({ ...x, types: toggle(x?.types, k) }))}>{t(`ctx.dayType.${k}` as MessageKey)}</button>)}</div>}
              {when !== "daily" && <small className="lay-note">{t(when === "types" ? (!r?.types?.length ? "lay.pickNone" : useOf(settings, "dayType") === "off" ? "lay.typesHidden" : "lay.typesNote") : r?.days?.length ? "lay.daysNote" : "lay.pickNone")}</small>}
            </div>
          )}
          <div className="checks"><label><input type="checkbox" checked={google} onChange={() => change(id, (x) => withGoogle(x, !google, today))} /> {t("lay.google")}</label>{!google && <small className="lay-note">{t("lay.keptNote")}</small>}</div>
          {n > 1 && <div className="lay-foot"><span>{t("lay.place")}</span>{arrows(id, name, i === 0, i === n - 1)}</div>}
          {own && editing !== id && <button type="button" className="compact lay-edit" onClick={() => setEditing(id)}>{t("own.edit")}</button>}
        </div>
        {own && editing === id && <HabitEditor habit={own} blocks={places} onSave={save} onCancel={() => setEditing(null)} onDelete={isOwn(own) ? () => void drop(own.id) : undefined} />}
      </details>
    );
  };

  return (
    <>
      {blocks.map((b, i) => {
        const title = blockTitle(b, t);
        return (
          <section className="block" key={b.id}>
            <div className="lay-h"><Head title={title} />{arrows(b.id, title, i === 0, i === blocks.length - 1)}</div>
            {b.fields.length > 0 && <div className="ex-list">{b.fields.map((id, k) => field(id, k, b.fields.length))}</div>}
            {b.id === "habits" && <Link className="link" to="/settings/habits">{t("lay.habits")} →</Link>}
            {adding === b.id && (
              <div className="ex-card lay-new"><b>{t("own.newField")}</b>
                <HabitEditor habit={{ id: newId("own"), title: "", minVersion: "", enabled: true, activeFrom: today, remind: null, block: b.id, measure: { type: "text" } }} blocks={places} onSave={add} onCancel={() => setAdding(null)} />
              </div>
            )}
            {naming === b.id && <BlockName title={title} onSave={(v) => name(b.id, v)} onCancel={() => setNaming(null)} />}
            {takesOwn(b) && adding !== b.id && naming !== b.id && (
              <div className="pill-row lay-acts">
                <button type="button" className="link" onClick={() => { setAdding(b.id); setEditing(null); }}>{t("own.addField")}</button>
                {b.title != null && <button type="button" className="link" onClick={() => setNaming(b.id)}>{t("own.rename")}</button>}
                {b.title != null && <button type="button" className="link" onClick={() => void dropBlock(b)}>{t("own.blockDelete")}</button>}
              </div>
            )}
          </section>
        );
      })}
      {naming === "new"
        ? <section className="block"><BlockName title="" onSave={(v) => name("new", v)} onCancel={() => setNaming(null)} /></section>
        : <div className="actions"><button type="button" onClick={() => setNaming("new")}>{t("own.addBlock")}</button></div>}
      {changedLayout(settings) && <div className="actions"><button type="button" onClick={() => void reset()}>{t("lay.reset")}</button></div>}
    </>
  );
}

/** The name of an own block, saved with the button or Enter. */
function BlockName({ title, onSave, onCancel }: { title: string; onSave: (v: string) => void; onCancel: () => void }) {
  const { t } = useI18n();
  const [v, setV] = useState(title);
  return (
    <form className="lay-name" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSave(v.trim()); }}>
      <label className="field"><span>{t("own.blockName")}</span><input type="text" autoFocus maxLength={40} value={v} placeholder={t("own.blockPh")} onChange={(e) => setV(e.target.value)} /></label>
      <div className="pill-row">
        <button type="submit" className="primary compact" disabled={!v.trim() || v.trim() === title}>{t("common.save")}</button>
        <button type="button" className="compact" onClick={onCancel}>{t("common.cancel")}</button>
      </div>
    </form>
  );
}
