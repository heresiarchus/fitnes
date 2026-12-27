import { hasShell } from "./shell";

/** While the start screen covers the page nothing on it can be seen: what moves once waits for it. */
let covered = hasShell();
const waiting = new Set<() => void>();

/** Runs `go` when the page can be seen: now, or once the start screen has gone. Returns the way to call it off. */
export function whenSeen(go: () => void): () => void {
  if (!covered) { go(); return () => {}; }
  waiting.add(go);
  return () => { waiting.delete(go); };
}

export function uncover() {
  covered = false;
  waiting.forEach((go) => go());
  waiting.clear();
}
