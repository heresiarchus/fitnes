import type { MessageKey, TFn } from "../i18n";
import { ddmm, parseIso } from "./date";
import { fmt, fmtInt, fmtKg, hmin } from "./format";
import type { Lang } from "./types";
import type { Fact } from "./weekly";

/** Below this a difference in per cent is "about the same". */
const SAME = 2;

/**
 * The week told in a few sentences, put together by rules from the facts: only what the records
 * say, no advice. `*word*` marks what is shown in bold. Warnings are kept apart: they are shown
 * as lines of their own.
 */
export function weekStory(facts: Fact[], t: TFn, lang: Lang): { story: string[]; alerts: string[] } {
  const story: string[] = [], alerts: string[] = [];
  // "у понеділок", "on Monday": the form that follows a preposition.
  const wd = (d: string) => t("wk.on").split(",")[(parseIso(d).getDay() + 6) % 7];
  for (const f of facts) {
    switch (f.k) {
      case "steps": {
        const d = f.pct == null ? "" : Math.abs(f.pct) < SAME ? t("wk.s.same") : t("wk.s.diff", { n: `${fmt(Math.abs(f.pct), lang, 0)}%`, m: t(f.pct > 0 ? "wk.s.more" : "wk.s.fewer") });
        story.push(t(f.n < 7 ? "wk.s.stepsPart" : "wk.s.steps", { v: fmtInt(f.total, lang), n: f.n, avg: fmtInt(f.avg, lang), d }));
        if (f.n > 1) story.push(t("wk.s.best", { day: wd(f.best.date), v: fmtInt(f.best.v, lang) }));
        break;
      }
      case "active": story.push(t("wk.s.active", { v: fmtInt(f.min, lang), g: f.goal })); break;
      case "sleep":
        story.push(t("wk.s.sleep", { v: hmin(f.avg * 60), ok: f.ok, n: f.n }));
        if (f.n > 1 && f.low.v < 7) story.push(t("wk.s.low", { day: wd(f.low.date), v: hmin(f.low.v * 60) }));
        break;
      case "weight":
        if (Math.abs(f.d) < 0.05) story.push(t("wk.s.weightSame"));
        else story.push(t("wk.s.weight", { d: `${f.d > 0 ? "+" : "−"}${fmt(Math.abs(f.d), lang)}` }) + (f.run >= 3 ? t(f.d > 0 ? "wk.s.up" : "wk.s.down", { n: f.run }) : "") + ".");
        break;
      case "pulse": story.push(t("wk.s.pulse", { v: fmtInt(f.avg, lang), d: f.d == null ? "" : Math.abs(f.d) < 1 ? t("wk.s.same") : t("wk.s.diff", { n: fmtInt(Math.abs(f.d), lang), m: t(f.d > 0 ? "wk.s.higher" : "wk.s.lower") }) })); break;
      case "bp": story.push(t("wk.s.bp", { s: f.sys, d: f.dia })); break;
      case "win.stepRecord": story.push(t("wk.win.stepRecord", { v: fmtInt(f.v, lang), d: ddmm(f.date) })); break;
      case "win.streak": story.push(t("wk.win.streak", { n: f.n })); break;
      case "win.milestone": story.push(t("wk.win.milestone", { p: f.pct })); break;
      case "win.who": story.push(t("wk.win.who")); break;
      case "jump": story.push(t("wk.jump", { day: wd(f.date), d: fmtKg(f.d, lang), why: f.causes.map((c) => t(`wk.why.${c}` as MessageKey)).join("; ") })); break;
      case "sig.stepsDrop": alerts.push(t("wk.sig.stepsDrop", { p: fmt(Math.abs(f.pct), lang, 0) })); break;
      case "sig.shortSleep": alerts.push(t("wk.sig.shortSleep")); break;
      case "sig.weightUp": alerts.push(t("wk.sig.weightUp", { d: fmtKg(f.d, lang, 2) })); break;
      case "sig.pulse": alerts.push(t("wk.sig.pulse", { d: fmtInt(f.d, lang) })); break;
      case "sig.bp": alerts.push(t("wk.sig.bp", { s: f.sys, d: f.dia })); break;
      case "goalUp": break;
    }
  }
  return { story, alerts };
}
