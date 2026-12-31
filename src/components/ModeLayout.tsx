import { useState } from "react";
import { newId, updateSettings } from "../db";
import { type MessageKey, useI18n } from "../i18n";
import { blocksOf, useOf } from "../lib/layout";
import { changedIn, PRESET_IDS, type PresetId, presetMode, withMode, withoutMode, withType, withUse } from "../lib/modeSetup";
import { DAY_TYPES, type DayMode, type FieldId, type Settings } from "../lib/types";
import { ask } from "./Ask";
import { Chevron } from "./Card";
import { blockTitle, fieldTitle, ruleText, useName, usesOf } from "./fieldText";
import { Head } from "./Head";

/** The usual record and the sets: which of them the page below is about, and new ones to add. */
export function ModeTabs({ settings, open, onOpen }: { settings: Settings; open: string; onOpen: (id: string) => void }) {
  const { t } = useI18n();
  const modes = settings.modes ?? [];
  /** A ready set whose name is taken is already here. */
  const ready = PRESET_IDS.filter((p) => !modes.some((m) => m.title === t(`mode.p.${p}` as MessageKey)));
  function add(p: PresetId | null) {
    const id = newId("mode");
    void updateSettings((s) => ({ modes: [...(s.modes ?? []), p ? presetMode(s, p, id, t(`mode.p.${p}` as MessageKey)) : { id, title: t("mode.newName"), fields: {} }] }));
    onOpen(id);
  }
  return (
    <section className="block">
      <Head title={t("mode.title")} help={t("mode.help")} />
      {!modes.length && <p className="status" style={{ margin: 0 }}>{t("mode.empty")}</p>}
      {modes.length > 0 && (
        <div className="pill-row" role="radiogroup" aria-label={t("mode.title")}>
          {[{ id: "", title: t("mode.usual") }, ...modes].map((m) => <button key={m.id} type="button" role="radio" aria-checked={open === m.id} className={"pill" + (open === m.id ? " on" : "")} onClick={() => onOpen(m.id)}>{m.title}</button>)}
        </div>
      )}
      <div className="pill-row lay-acts">
        {ready.map((p) => <button key={p} type="button" className="link" onClick={() => add(p)}>+ {t(`mode.p.${p}` as MessageKey)}</button>)}
        <button type="button" className="link" onClick={() => add(null)}>+ {t("mode.own")}</button>
      </div>
    </section>
  );
}

/** One set: its name, when it is on, and what it asks differently. */
export function ModeLayout({ settings, mode, onGone }: { settings: Settings; mode: DayMode; onGone: () => void }) {
  const { t, lang } = useI18n();
  const [title, setTitle] = useState(mode.title);
  const n = changedIn(settings, mode).length;
  const rename = () => { const v = title.trim(); if (!v) setTitle(mode.title); else if (v !== mode.title) void updateSettings((s) => withMode(s, mode.id, { title: v })); };
  async function drop() {
    if (await ask({ title: t("mode.deleteQ", { m: mode.title }), text: t("mode.deleteText"), yes: t("common.delete") })) { onGone(); void updateSettings((s) => withoutMode(s, mode.id)); }
  }

  const field = (id: FieldId) => {
    const name = fieldTitle(settings, id, t), own = mode.fields[id], now = own ?? useOf(settings, id);
    return (
      <details className={"ex-card lay-f" + (now === "off" ? " off" : "")} key={id}>
        <summary>
          <span className="ex-name"><b>{name}</b><small className={own ? "changed" : undefined}>{own ? `${t(own === "opt" && usesOf(id).length < 3 ? "lay.shown" : `lay.${own}`)} · ${t("mode.changed")}` : ruleText(settings, id, t, lang)}</small></span>
          <Chevron />
        </summary>
        <div className="lay-body">
          <div className="seg full" role="radiogroup" aria-label={name}>
            {usesOf(id).map((u) => <button key={u} type="button" role="radio" aria-checked={now === u} className={now === u ? "on" : ""} onClick={() => void updateSettings((s) => withUse(s, mode.id, id, u))}>{useName(id, u, t)}</button>)}
          </div>
          {own && <div className="lay-foot"><span>{t("mode.usually", { r: ruleText(settings, id, t, lang) })}</span><button type="button" className="compact" onClick={() => void updateSettings((s) => withUse(s, mode.id, id, null))}>{t("mode.asUsual")}</button></div>}
        </div>
      </details>
    );
  };

  return (
    <>
      <section className="block">
        <Head title={mode.title} sub={n ? t("mode.n", { n }) : t("mode.none")} />
        <label className="field"><span>{t("mode.name")}</span><input type="text" maxLength={30} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></label>
        <div className="field"><span>{t("mode.types")}</span>
          <div className="pill-row">{DAY_TYPES.map((k) => <button key={k} type="button" className={"pill" + (mode.types?.includes(k) ? " on" : "")} aria-pressed={!!mode.types?.includes(k)} onClick={() => void updateSettings((s) => withType(s, mode.id, k))}>{t(`ctx.dayType.${k}` as MessageKey)}</button>)}</div>
        </div>
        <div className="checks"><label><input type="checkbox" checked={!!mode.stays} onChange={() => void updateSettings((s) => withMode(s, mode.id, { stays: mode.stays ? undefined : true }))} /> {t("mode.staysOn")}</label><small className="lay-note">{t(mode.stays ? "mode.staysNote" : "mode.dayNote")}</small></div>
        <div className="actions"><button type="button" className="danger" onClick={() => void drop()}>{t("mode.delete")}</button></div>
      </section>
      {blocksOf(settings).filter((b) => b.fields.length > 0).map((b) => (
        <section className="block" key={b.id}><Head title={blockTitle(b, t)} /><div className="ex-list">{b.fields.map(field)}</div></section>
      ))}
    </>
  );
}
