import { Link } from "react-router-dom";
import { updateSettings } from "../db";
import { type MessageKey, type TFn, useI18n } from "../i18n";
import { iso, parseIso } from "../lib/date";
import { type BlockId, blocksOf, changedLayout, habitField, moved, NEVER_ASKED, toGoogle, useOf, usualLayout, withGoogle } from "../lib/layout";
import { DAY_TYPES, type FieldId, type FieldRule, type Lang, type Settings } from "../lib/types";
import { ask } from "./Ask";
import { Head } from "./Head";

/** Monday first; the dates are any week that starts on a Sunday. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const weekday = (wd: number, lang: Lang) => parseIso(`2026-11-0${wd + 1}`).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { weekday: "short" });

const fieldTitle = (s: Settings, id: FieldId, t: TFn) => (id.startsWith("habit:") ? s.habits.find((h) => habitField(h) === id)?.title || t("habit.name") : t(`lay.f.${id}` as MessageKey));

/** "обов'язково · пн, чт", "за бажанням", "сховано": the field's rule in a few words. */
function ruleText(s: Settings, id: FieldId, t: TFn, lang: Lang): string {
  const use = useOf(s, id), r = s.layout?.[id];
  if (use === "off") return t("lay.off");
  if (use === "opt") return t(NEVER_ASKED.has(id) ? "lay.shown" : "lay.opt");
  const when = r?.types?.length ? r.types.map((k) => t(`ctx.dayType.${k}` as MessageKey)).join(", ") : r?.days?.length ? WEEK.filter((d) => r.days!.includes(d)).map((d) => weekday(d, lang)).join(", ") : "";
  return t("lay.req") + (when ? ` · ${when}` : "");
}

/** What the day's record is made of: every field with its place, when it is asked for, and whether the Google table gets it. */
export function RecordLayout({ settings }: { settings: Settings }) {
  const { t, lang } = useI18n();
  const blocks = blocksOf(settings);

  /** Changes one field's rule, starting from what is stored now. */
  const change = (id: FieldId, f: (r: FieldRule | undefined) => FieldRule) => void updateSettings((s) => ({ layout: { ...s.layout, [id]: Object.fromEntries(Object.entries(f(s.layout?.[id])).filter(([, v]) => v !== undefined)) as FieldRule } }));
  function use(id: FieldId, to: "req" | "opt" | "off") {
    if (!id.startsWith("habit:")) return change(id, (r) => ({ ...r, use: to }));
    // A habit is put away with its own switch, the one on the habits' page.
    void updateSettings((s) => ({
      habits: s.habits.map((h) => (habitField(h) === id ? { ...h, enabled: to !== "off", ...(to !== "off" && !h.enabled ? { activeFrom: h.activeFrom ?? iso(new Date()) } : {}) } : h)),
      ...(to === "off" ? {} : { layout: { ...s.layout, [id]: { ...s.layout?.[id], use: to } } }),
    }));
  }
  const move = (id: string, by: -1 | 1) => void updateSettings((s) => moved(s, id, by) ?? {});
  async function reset() {
    if (await ask({ title: t("lay.resetQ"), text: t("lay.resetText"), yes: t("lay.reset") })) void updateSettings((s) => usualLayout(s, iso(new Date())));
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
    const toggle = <T,>(list: T[] | undefined, x: T) => (list?.includes(x) ? list.filter((y) => y !== x) : [...(list ?? []), x]);
    return (
      <details className={"ex-card lay-f" + (now === "off" ? " off" : "")} key={id}>
        <summary>
          <span className="ex-name"><b>{name}</b><small>{ruleText(settings, id, t, lang)}{google ? "" : ` · ${t("lay.noGoogle")}`}</small></span>
          <span className="chev" aria-hidden="true">›</span>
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
              {when === "days" && <div className="lay-days">{WEEK.map((d) => <button key={d} type="button" className={"chip" + (r?.days?.includes(d) ? " on" : "")} aria-pressed={!!r?.days?.includes(d)} onClick={() => change(id, (x) => ({ ...x, days: toggle(x?.days, d) }))}>{weekday(d, lang)}</button>)}</div>}
              {when === "types" && <div className="pill-row">{DAY_TYPES.map((k) => <button key={k} type="button" className={"pill" + (r?.types?.includes(k) ? " on" : "")} aria-pressed={!!r?.types?.includes(k)} onClick={() => change(id, (x) => ({ ...x, types: toggle(x?.types, k) }))}>{t(`ctx.dayType.${k}` as MessageKey)}</button>)}</div>}
              {when !== "daily" && <small className="lay-note">{t(when === "types" ? (!r?.types?.length ? "lay.pickNone" : useOf(settings, "dayType") === "off" ? "lay.typesHidden" : "lay.typesNote") : r?.days?.length ? "lay.daysNote" : "lay.pickNone")}</small>}
            </div>
          )}
          <div className="checks"><label><input type="checkbox" checked={google} onChange={() => change(id, (x) => withGoogle(x, !google, iso(new Date())))} /> {t("lay.google")}</label>{!google && <small className="lay-note">{t("lay.keptNote")}</small>}</div>
          {n > 1 && <div className="lay-foot"><span>{t("lay.place")}</span>{arrows(id, name, i === 0, i === n - 1)}</div>}
        </div>
      </details>
    );
  };

  return (
    <>
      {blocks.map((b, i) => {
        const title = t(`lay.b.${b.id satisfies BlockId}` as MessageKey);
        return (
          <section className="block" key={b.id}>
            <div className="lay-h"><Head title={title} />{arrows(b.id, title, i === 0, i === blocks.length - 1)}</div>
            <div className="ex-list">{b.fields.map((id, k) => field(id, k, b.fields.length))}</div>
            {b.id === "habits" && <Link className="link" to="/settings/habits">{t("lay.habits")} →</Link>}
          </section>
        );
      })}
      {changedLayout(settings) && <div className="actions"><button type="button" onClick={() => void reset()}>{t("lay.reset")}</button></div>}
    </>
  );
}
