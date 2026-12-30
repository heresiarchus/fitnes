import { type CSSProperties, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { openHealthSettings } from "../health";
import { type MessageKey, type TFn, useI18n } from "../i18n";
import { iso } from "../lib/date";
import type { Settings } from "../lib/types";
import { fromWatch } from "../lib/types";
import { APK_URL, backgroundNow, type BackgroundRun, isNative, pinWidget, WIDGET_SIZES, widgetBackground, type WidgetInfo, widgetInfo, type WidgetSize } from "../native";
import { hasShell } from "../shell";
import { DesktopWidget } from "./DesktopWidget";
import { Head } from "./Head";

/** The home-screen widget: its sizes, how to put one there, and steps that arrive without opening the app. */
export function WidgetSettings({ settings }: { settings: Settings }) {
  const { t, lang } = useI18n();
  const [info, setInfo] = useState<WidgetInfo | null>(null);
  const [hint, setHint] = useState<WidgetSize | null>(null);
  const [refused, setRefused] = useState(false);
  const [busy, setBusy] = useState(false);
  const shell = hasShell();
  const look = useCallback(() => { if (shell) void widgetInfo().then(setInfo).catch(() => {}); }, [shell]);
  useEffect(() => {
    look();
    // Back from the home screen, where a widget may have been placed or taken away.
    const on = () => { if (document.visibilityState === "visible") look(); };
    document.addEventListener("visibilitychange", on);
    window.addEventListener("focus", on);
    return () => { document.removeEventListener("visibilitychange", on); window.removeEventListener("focus", on); };
  }, [look]);

  async function add(size: WidgetSize) {
    setHint(null);
    let asked = false;
    try { asked = !!info?.canPin && await pinWidget(size); } catch { /* shown below as "by hand" */ }
    if (!asked) setHint(size); else setTimeout(look, 1500);
  }
  async function background(on: boolean) {
    setRefused(false);
    try { const r = await widgetBackground(on); setInfo(r); if (on && !r.background.on) setRefused(true); } catch { setRefused(on); }
  }

  // A round takes the phone a few seconds; the list below shows it once it is through.
  async function now() {
    const before = info?.background.runs?.[0]?.at ?? 0;
    setBusy(true);
    try {
      await backgroundNow();
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const next = await widgetInfo();
        setInfo(next);
        if ((next.background.runs?.[0]?.at ?? 0) > before) break;
      }
    } catch { /* the list says what happened last */ } finally { setBusy(false); }
  }

  const bg = info?.background, watch = fromWatch(settings, "steps");
  const on = !!bg?.on && bg.allowed;
  const placed = info ? WIDGET_SIZES.some((s) => info.placed[s] > 0) : false;
  const time = (ms: number) => { const d = new Date(ms); return (iso(d) === iso(new Date()) ? "" : d.toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { day: "numeric", month: "long" }) + ", ") + d.toTimeString().slice(0, 5); };
  const runs = bg?.runs ?? [], whole = runs.find((r) => r.page === "ok" && r.health === "ok");
  // Older shells read only steps, and only for a widget.
  const status = bg?.full ? (whole ? t("wdg.bgLastAll", { t: time(whole.at) }) : t("wdg.bgWait")) : !placed ? t("wdg.bgNoWidget") : bg?.at ? t("wdg.bgLast", { t: time(bg.at) }) : t("wdg.bgWait");
  const good = bg?.full ? !!whole : placed && !!bg?.at;

  return (
    <>
      <section className="block">
        <Head title={t("wdg.title")} help={t("wdg.help")} />
        {!shell && (
          <>
            <p className="help-text">{t(isNative ? "wdg.oldShell" : "wdg.webOnly")}</p>
            <a className="btn primary block" href={APK_URL}>{t("remind.getApk")}</a>
          </>
        )}
        <ul className="plain wdg-list">
          {WIDGET_SIZES.map((size) => {
            const [w, h] = size.split("x").map(Number), n = info?.placed[size] ?? 0;
            return (
              <li key={size}>
                <i className="wdg-prev" style={{ "--w": w, "--h": h } as CSSProperties} aria-hidden="true" />
                <span><b>{w}×{h}</b><small>{t(`wdg.s.${size}` as MessageKey)}</small>{n > 0 && <small className="ok">{t("wdg.placed", { n })}</small>}</span>
                {shell && <button type="button" className="compact" aria-label={t("wdg.addAria", { s: `${w}×${h}` })} onClick={() => void add(size)}>{t("wdg.add")}</button>}
                {hint === size && <p className="help-text" role="status">{t("wdg.byHand")}</p>}
              </li>
            );
          })}
        </ul>
        <p className="status" style={{ margin: 0 }}>{t("wdg.resize")}</p>
      </section>
      {shell && (
        <section className="block">
          <Head title={t("wdg.bg")} help={t(bg?.full ? "wdg.bgHelpAll" : "wdg.bgHelp")} />
          {!watch ? <p className="help-text">{t("wdg.bgLink")} <Link to={settings.healthLinked ? "/settings/sources" : "/settings/connect"}>{t(settings.healthLinked ? "cat.sources" : "cat.connect")}</Link></p>
            : bg && !bg.supported ? <p className="help-text">{t("wdg.bgNo")}</p>
              : (
                <>
                  <div className="seg full" role="radiogroup" aria-label={t("wdg.bg")}>
                    {[true, false].map((v) => <button key={String(v)} type="button" role="radio" disabled={!bg} aria-checked={on === v} className={on === v ? "on" : ""} onClick={() => void background(v)}>{t(v ? "remind.on" : "remind.off")}</button>)}
                  </div>
                  {on && <p className={"status" + (good ? " ok" : "")} style={{ margin: 0 }} role="status">{status}</p>}
                  {on && bg.full && <div className="actions"><button type="button" disabled={busy} onClick={() => void now()}>{t(busy ? "wdg.nowBusy" : "wdg.now")}</button></div>}
                  {on && runs.length > 0 && (
                    <details>
                      <summary>{t("wdg.runs")}</summary>
                      <ul className="plain wdg-runs">{runs.map((r) => <li key={r.at}><b>{time(r.at)}</b><span>{runText(r, t)}</span></li>)}</ul>
                    </details>
                  )}
                  {bg && !bg.full && <p className="help-text">{t("wdg.bgOld")} <a href={APK_URL}>{t("remind.getApk")}</a></p>}
                  {(refused || (bg?.on && !bg.allowed)) && (
                    <>
                      <p className="status err" role="alert" style={{ margin: 0 }}>{t("wdg.bgRefused")}</p>
                      <div className="actions"><button type="button" onClick={() => void openHealthSettings()}>{t("hc.permissions")}</button></div>
                    </>
                  )}
                </>
              )}
        </section>
      )}
      {!isNative && <DesktopWidget />}
    </>
  );
}

const WHY: Record<string, MessageKey> = { later: "wdg.r.later", error: "wdg.r.error", quota: "wdg.r.quota" };
/** One round in words: by whom it was started, and how each part went. What isn't set up is left out. */
function runText(r: BackgroundRun, t: TFn): string {
  const parts = r.page === "ok"
    ? (["health", "account", "table"] as const).filter((k) => r[k] && r[k] !== "off").map((k) => t(`wdg.r.${k}`) + (r[k] === "ok" ? " ✓" : ": " + t(WHY[r[k]!])))
    : [t(`wdg.r.${r.page}`)];
  return [t(`wdg.how.${r.how}`), ...parts, r.error].filter(Boolean).join(" · ");
}
