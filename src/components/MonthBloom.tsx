import { useRef, useState } from "react";
import { type TFn, useI18n } from "../i18n";
import { BLOOM, FULL, petalLine, petals } from "../lib/bloom";
import { parseIso } from "../lib/date";
import { saveBlob } from "../lib/download";
import { fmtInt } from "../lib/format";
import type { DaysMap } from "../lib/types";
import { isNative } from "../native";
import { hasShell } from "../shell";
import { Head } from "./Head";

/** The month as a flower: a petal a day, as long as its steps and in the colour of its rating. */
export function MonthBloom({ days, dates }: { days: DaysMap; dates: string[] }) {
  const { t, lang } = useI18n();
  const svg = useRef<SVGSVGElement>(null);
  const [err, setErr] = useState(false);
  const ps = petals(days, dates), have = ps.filter((p) => p.len != null || p.feel != null).length;
  const month = parseIso(dates[0]).toLocaleDateString(lang === "uk" ? "uk-UA" : "en-GB", { month: "long" });
  if (!have) return null;
  const save = async () => {
    setErr(false);
    try { await saveBlob(`fitnes-${dates[0].slice(0, 7)}.png`, await toPng(svg.current!, `${month} ${dates[0].slice(0, 4)}`)); } catch { setErr(true); }
  };
  return (
    <section className="block bloom-card">
      <Head title={t("bloom.title")} help={t("bloom.help", { n: fmtInt(FULL, lang) })} />
      <svg ref={svg} className="bloom" viewBox="0 0 300 300" role="img" aria-label={describe(t, ps)}>
        {ps.map((p) => {
          const l = petalLine(p), c = p.feel == null ? undefined : BLOOM[p.feel - 1];
          return p.len == null
            ? <circle key={p.date} cx={l.x1} cy={l.y1} r="2.5" fill={c ?? "currentColor"} opacity={c ? 1 : 0.35} />
            : <line key={p.date} {...l} stroke={c ?? "#8a9793"} strokeWidth="9" strokeLinecap="round" />;
        })}
        <text x="150" y="147" textAnchor="middle" fontSize="16" fontWeight="800" fill="currentColor">{month}</text>
        <text x="150" y="166" textAnchor="middle" fontSize="14" fill="currentColor">{dates[0].slice(0, 4)}</text>
      </svg>
      <p className="mlegend">
        <span>{t("bloom.feel")}</span>
        {BLOOM.map((c, i) => <span key={c}><i className="lg-dot" style={{ background: c }} />{i + 1}</span>)}
        {ps.some((p) => p.len != null && p.feel == null) && <span><i className="lg-dot" style={{ background: "#8a9793" }} />{t("wx.none")}</span>}
      </p>
      {/* An older Android app can't take files from a page; there the button would do nothing. */}
      {(!isNative || hasShell()) && <div className="actions no-print"><button type="button" onClick={() => void save()}>{t("bloom.save")}</button></div>}
      {err && <p className="status err" role="alert" style={{ margin: 0 }}>{t("bloom.err")}</p>}
    </section>
  );
}

const describe = (t: TFn, ps: ReturnType<typeof petals>) =>
  t("bloom.aria", { steps: ps.filter((p) => p.len != null).length, feel: ps.filter((p) => p.feel != null).length });

/** The drawing on a plain ground, as a square picture. */
async function toPng(el: SVGSVGElement, alt: string): Promise<Blob> {
  const css = getComputedStyle(el), copy = el.cloneNode(true) as SVGSVGElement, size = 1080;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(size)); copy.setAttribute("height", String(size));
  copy.setAttribute("color", css.color);
  copy.setAttribute("font-family", "system-ui, Roboto, sans-serif");
  copy.setAttribute("aria-label", alt);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = c.height = size;
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface-hi").trim() || "#ffffff";
    g.fillRect(0, 0, size, size);
    g.drawImage(img, 0, 0, size, size);
    return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
  } finally { URL.revokeObjectURL(url); }
}
