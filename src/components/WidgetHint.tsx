import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useI18n } from "../i18n";
import type { Settings } from "../lib/types";
import { fromWatch } from "../lib/types";
import { widgetBackground, type WidgetInfo, widgetInfo } from "../native";
import { hasShell } from "../shell";
import { Art } from "./Art";

const HIDDEN = "fitnes.widgetHintHidden";
const hidden = () => { try { return localStorage.getItem(HIDDEN) === "1"; } catch { return false; } };

/** New numbers come only when the app is opened (older shells: that matters to a widget): one tap changes that. Null when there is nothing to say. */
export function useWidgetHint(settings: Settings) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [info, setInfo] = useState<WidgetInfo | null>(null);
  const [off, setOff] = useState(hidden);
  const wanted = !off && hasShell() && fromWatch(settings, "steps");
  useEffect(() => {
    if (!wanted) return;
    const look = () => { if (document.visibilityState === "visible") void widgetInfo().then(setInfo).catch(() => {}); };
    look();
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [wanted]);

  const bg = info?.background;
  if (!wanted || !info || !bg?.supported || (bg.on && bg.allowed)) return null;
  const placed = Object.values(info.placed).some((n) => n > 0);
  if (!placed && !bg.full) return null;
  const title = t(placed ? "wdg.hint" : "wdg.hintApp");
  // Refused, or nothing asked: the settings page says what to do next.
  const turnOn = async () => {
    const r = await widgetBackground(true).catch(() => null);
    if (r?.background.on) setInfo(r); else navigate("/settings/widget");
  };
  return (
    <section className="yd-card" aria-label={title}>
      <button type="button" className="yd-go" onClick={() => void turnOn()}>
        <span className="card-ic"><Art name="widget" /></span>
        <span><b>{title}</b><small>{t(bg.full ? "wdg.hintSubAll" : "wdg.hintSub")}</small></span>
        <span className="chev" aria-hidden="true">›</span>
      </button>
      <button type="button" className="yd-x" aria-label={t("wdg.hintHide")} onClick={() => { try { localStorage.setItem(HIDDEN, "1"); } catch { /* asked again next time */ } setOff(true); }}>✕</button>
    </section>
  );
}
