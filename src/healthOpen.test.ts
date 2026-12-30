import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** The phone in a pocket: Health Connect answers only an app that is on the screen. */
const h = vi.hoisted(() => ({ visible: true, front: true, reads: 0, refused: 0, state: { on: true } as Record<string, unknown> }));
const on: Record<string, (() => void)[]> = {};
vi.stubGlobal("document", { get visibilityState() { return h.visible ? "visible" : "hidden"; }, addEventListener: (n: string, f: () => void) => { (on[n] ??= []).push(f); } });
const ask = async () => { if (!h.visible || !h.front) { h.refused++; throw new Error("SecurityException: not in foreground"); } h.reads++; return { samples: [], workouts: [] }; };
vi.mock("@capgo/capacitor-health", () => ({ Health: { checkAuthorization: async () => ({ readAuthorized: ["steps"] }), readSamples: ask, queryAggregated: ask, queryWorkouts: ask } }));
vi.mock("./native", () => ({ isNative: true, onAppActive: () => {} }));
vi.mock("./i18n", () => ({ makeT: () => (k: string) => k, loadLang: async () => {} }));
vi.mock("./db", () => ({
  getHealthState: async () => h.state, setHealthState: async (s: Record<string, unknown>) => { h.state = s; },
  getSettings: async () => ({ lang: "uk", healthLinked: true, sources: { steps: true } }), updateSettings: async () => {},
  changeDays: async () => [], saveItems: async () => {}, db: {},
}));
const show = (visible: boolean) => { h.visible = visible; on.visibilitychange.forEach((f) => f()); };

beforeEach(() => { vi.useFakeTimers({ now: new Date(2026, 11, 28, 12) }); h.reads = 0; h.refused = 0; });
afterEach(() => { vi.useRealTimers(); });

it("coming back always brings fresh numbers, however long the app was away", async () => {
  const { startAutoHealth } = await import("./health");
  startAutoHealth();
  await vi.advanceTimersByTimeAsync(100);
  expect(h.reads).toBeGreaterThan(0);

  for (const minutes of [2, 9, 61]) {
    show(false);
    h.reads = 0;
    await vi.advanceTimersByTimeAsync(minutes * 60_000);
    expect(h.reads + h.refused).toBe(0); // nothing is tried in the pocket
    show(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(h.reads).toBeGreaterThan(0);
  }

  // Android shows the page a moment before Health Connect sees the app in front.
  show(false);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  h.reads = 0;
  h.front = false;
  show(true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(h.reads).toBe(0);
  h.front = true;
  await vi.advanceTimersByTimeAsync(1000);
  expect(h.reads).toBeGreaterThan(0);

  // A glance away and back doesn't spend Health Connect's limit.
  h.reads = 0;
  show(false);
  await vi.advanceTimersByTimeAsync(20_000);
  show(true);
  await vi.advanceTimersByTimeAsync(1000);
  expect(h.reads).toBe(0);
  // Left open, it keeps itself up to date.
  await vi.advanceTimersByTimeAsync(6 * 60_000);
  expect(h.reads).toBeGreaterThan(0);
});
