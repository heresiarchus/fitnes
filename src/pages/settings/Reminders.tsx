import { EveningDays } from "../../components/EveningDays";
import { Head } from "../../components/Head";
import { ReminderStylePicker } from "../../components/ReminderStylePicker";
import { updateSettings } from "../../db";
import { useI18n } from "../../i18n";
import { useOf } from "../../lib/layout";
import type { ReminderCfg, ReminderKind, Settings } from "../../lib/types";
import { APK_URL, askNotifications, isNative } from "../../native";
import { SubH } from "./common";

/** The evening check and the Monday summary. */
export function Reminders({ settings, notifOk, setNotifOk }: { settings: Settings; /** Android lets the app notify. */ notifOk: boolean; setNotifOk: (ok: boolean) => void }) {
  const { t } = useI18n();
  const setReminder = (k: ReminderKind, patch: Partial<ReminderCfg>) =>
    updateSettings({ reminders: { ...settings.reminders, [k]: { ...settings.reminders[k], ...patch } } });
  const ev = settings.reminders.evening;
  const onOff = (on: boolean, set: (v: boolean) => void, label: string) => (
    <div className="seg full" role="radiogroup" aria-label={label}>
      <button type="button" role="radio" aria-checked={on} className={on ? "on" : ""} onClick={() => set(true)}>{t("remind.on")}</button>
      <button type="button" role="radio" aria-checked={!on} className={!on ? "on" : ""} onClick={() => set(false)}>{t("remind.off")}</button>
    </div>
  );
  return (
    <section className="block">
      {!isNative && (
        <>
          <p className="help-text">{t("remind.webOnly")}</p>
          <a className="btn primary block" href={APK_URL}>{t("remind.getApk")}</a>
        </>
      )}
      {isNative && !notifOk && (
        <>
          <p className="status err" style={{ margin: 0 }}>{t("remind.denied")}</p>
          <div className="actions"><button type="button" className="primary" onClick={() => void askNotifications().then(setNotifOk)}>{t("remind.allow")}</button></div>
        </>
      )}
      <SubH title={t("remind.evening")} help={t("h.rem.evening")} />
      {onOff(ev.on, (v) => setReminder("evening", { on: v }), t("remind.evening"))}
      <div className="fields two">
        <div className="field"><Head as="label" title={t("remind.from")} help={t("h.rem.from")} />
          <input type="time" aria-label={t("remind.from")} value={ev.time} disabled={!ev.on} onChange={(e) => e.target.value && setReminder("evening", { time: e.target.value })} />
        </div>
        <div className="field"><Head as="label" title={t("remind.until")} help={t("h.rem.until")} />
          <input type="time" aria-label={t("remind.until")} value={ev.until ?? ""} disabled={!ev.on} onChange={(e) => e.target.value && setReminder("evening", { until: e.target.value })} />
        </div>
      </div>
      <div className="fields">
        <div className="field"><Head as="label" title={t("remind.every")} help={t("h.rem.every")} />
          <select aria-label={t("remind.every")} value={ev.every ?? 5} disabled={!ev.on} onChange={(e) => setReminder("evening", { every: Number(e.target.value) })}>
            {[5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m} {t("common.min")}</option>)}
          </select>
        </div>
      </div>
      <EveningDays settings={settings} onChange={(p) => setReminder("evening", p)} />
      {ev.on && <ReminderStylePicker value={ev.style} every={ev.every ?? 5} onChange={(style) => setReminder("evening", { style })}
        sound={ev.sound} soundTitle={ev.soundTitle} onSound={(sound, soundTitle) => setReminder("evening", { sound, soundTitle: soundTitle ?? ev.soundTitle })} />}
      <SubH title={t("remind.includeBp")} help={t("h.rem.bp")} />
      {onOff(useOf(settings, "bpPm") === "req", (v) => void updateSettings({ reminders: { ...settings.reminders, bp: { ...settings.reminders.bp, on: v } }, layout: { ...settings.layout, bpPm: { ...settings.layout?.bpPm, use: v ? "req" : "opt" } } }), t("remind.includeBp"))}
      <SubH title={t("remind.review")} help={t("h.rem.review")} />
      <div className="remind-ctl">
        {onOff(settings.reminders.review.on, (v) => setReminder("review", { on: v }), t("remind.review"))}
        <input type="time" aria-label={t("remind.time")} value={settings.reminders.review.time} disabled={!settings.reminders.review.on} onChange={(e) => e.target.value && setReminder("review", { time: e.target.value })} />
      </div>
    </section>
  );
}
