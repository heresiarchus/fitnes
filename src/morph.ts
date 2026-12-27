/**
 * A tile that grows into its page, and the page that shrinks back into the tile. Built on the
 * browser's view transitions; where they are missing, or motion is turned off, the page simply
 * changes, so nothing depends on it.
 */
const NAME = "fitnes-card";
let busy = false;

/** Waits for the new page: its place may appear a moment later than the address changes. */
async function find(selector: string): Promise<HTMLElement | null> {
  for (let i = 0; i < 25; i++) {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) return el;
    await new Promise((r) => setTimeout(r, 16));
  }
  return null;
}

export function morph(from: HTMLElement | null, go: () => void, to: string) {
  if (busy) return;
  if (!from || !document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { go(); return; }
  busy = true;
  const root = document.documentElement;
  from.style.viewTransitionName = NAME;
  root.classList.add("morph");
  let el: HTMLElement | null = null;
  const tr = document.startViewTransition(async () => {
    from.style.viewTransitionName = "";
    go();
    el = await find(to);
    if (el) el.style.viewTransitionName = NAME;
    // The page's own entrance would play over the growing tile.
    for (const a of document.getAnimations()) if (a instanceof CSSAnimation && (a.animationName === "rise" || a.animationName === "fade")) a.finish();
  });
  const end = () => { if (el) el.style.viewTransitionName = ""; from.style.viewTransitionName = ""; root.classList.remove("morph"); busy = false; };
  tr.finished.then(end, end);
}
