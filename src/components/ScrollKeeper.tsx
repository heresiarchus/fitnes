import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

/** Where each visited page was scrolled to. */
const kept = new Map<string, number>();

/** A page opened by a tap starts at its top; going back returns to the same place on the page. */
export function ScrollKeeper() {
  const { key } = useLocation();
  const how = useNavigationType();
  useLayoutEffect(() => { history.scrollRestoration = "manual"; }, []);
  useLayoutEffect(() => {
    const y = how === "POP" ? kept.get(key) ?? 0 : how === "PUSH" ? 0 : null;
    let raf = 0, tries = 0;
    const stop = () => cancelAnimationFrame(raf);
    // Drawings get their height a moment after the page appears: until then it may be too short.
    const put = () => { window.scrollTo(0, y!); if (Math.abs(window.scrollY - y!) > 2 && tries++ < 20) raf = requestAnimationFrame(put); };
    if (y != null) put();
    const on = () => { kept.set(key, window.scrollY); };
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("wheel", stop, { passive: true });
    return () => { stop(); window.removeEventListener("scroll", on); window.removeEventListener("touchstart", stop); window.removeEventListener("wheel", stop); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}
