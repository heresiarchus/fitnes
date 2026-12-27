import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { uncover } from "../launch";
import { hasShell, pageDrawn, splashOn, tellFirstPicture } from "../shell";
import { Logo } from "./Brand";

/** As large as on the start screen (ic_splash.xml), so the change from one to the other can't be seen. */
const SIZE = 124;
const FLY_MS = 480, FADE_MS = 240;
/** The start screen has gone by then, even on a slow phone. */
const LATEST_GONE_MS = 3500;
/** Whatever goes wrong, the page is uncovered after this. */
const LATEST_MS = 7000;
const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
/** The page is painted. A covered page may get no frames at all: then a short wait has to do. */
const painted = () => Promise.race([new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))), wait(120)]);

/**
 * The mark of the Android start screen goes on in the page and flies to its place in the header.
 * On other screens, or when a window is open, it only fades. In a browser there is nothing to do.
 */
export function Launch({ drawn }: { drawn: boolean }) {
  const [stage, setStage] = useState<"ask" | "cover" | "fly" | "done">(() => (hasShell() ? "ask" : "done"));
  const [ring, setRing] = useState<number>();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (stage !== "ask") return;
    let on = true;
    void splashOn().then((yes) => { if (on) setStage(yes ? "cover" : "done"); });
    return () => { on = false; };
  }, [stage]);
  useEffect(() => {
    if (stage === "done") { void (hasShell() && pageDrawn()); uncover(); return; }
    const id = setTimeout(() => setStage("done"), LATEST_MS);
    return () => clearTimeout(id);
  }, [stage]);
  useEffect(() => {
    if (stage !== "cover" || !drawn) return;
    let on = true;
    tellFirstPicture();
    void painted().then(() => Promise.race([pageDrawn(), wait(LATEST_GONE_MS)])).then(() => {
      if (on) setStage(matchMedia("(prefers-reduced-motion: reduce)").matches ? "done" : "fly");
    });
    return () => { on = false; };
  }, [stage, drawn]);

  useLayoutEffect(() => {
    if (stage !== "fly") return;
    const mark = box.current?.querySelector<SVGElement>(".logo");
    const place = document.querySelector('[role="dialog"]') ? null : document.querySelector<SVGElement>(".hero-mark .logo");
    const ground = box.current?.firstElementChild;
    if (!mark || !ground) { setStage("done"); return; }
    const root = document.documentElement;
    const ends: Animation[] = [ground.animate({ opacity: [1, 0] }, { duration: FADE_MS, easing: "ease-out", fill: "both" })];
    if (place) {
      const a = mark.getBoundingClientRect(), b = place.getBoundingClientRect();
      const [share = "0"] = (place.querySelector(".logo-ring")?.getAttribute("stroke-dasharray") ?? "0").split(" ");
      setRing(Math.max(0.001, Number(share) / 100));
      root.classList.add("launching");
      ends.push(mark.animate({ transform: ["none", `translate(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${b.width / a.width})`] }, { duration: FLY_MS, easing: "cubic-bezier(0.5, 0, 0.1, 1)", fill: "both" }));
    } else ends.push(mark.animate({ opacity: [1, 0] }, { duration: FADE_MS, easing: "ease-out", fill: "both" }));
    void Promise.all(ends.map((x) => x.finished)).then(() => setStage("done"), () => {});
    return () => { root.classList.remove("launching"); ends.forEach((x) => x.cancel()); };
  }, [stage]);

  if (stage !== "cover" && stage !== "fly") return null;
  return <div className="launch" aria-hidden="true" ref={box}><i /><Logo size={SIZE} progress={ring} /></div>;
}
