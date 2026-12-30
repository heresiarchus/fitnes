import { beforeEach, describe, expect, it, vi } from "vitest";
import type { HealthState } from "./db";

/*
 * Counts what one pull costs against Health Connect's read limit. Every page of up to 500
 * records is one call, like in the plugin. The fake phone holds what the owner's phone held:
 * a Samsung daily step total plus 135 minute records a day, the same for calories and distance.
 */
const PAGE = 500;
const h = vi.hoisted(() => ({ calls: 0, quota: false, pixel: false, unlisted: false, saved: [] as { date: string; steps?: number; activeMin?: number }[], state: undefined as HealthState | undefined }));

const recordsFor = (dataType: string, start: Date, end: Date) => {
  const out: { startDate: string; endDate: string; value: number; sourceName: string; deviceType?: string }[] = [];
  for (let d = new Date(start.getFullYear(), start.getMonth(), start.getDate()); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    if (h.pixel) {
      // A phone without Samsung Health in Health Connect: the phone's own counter, 40 steps a minute for an hour.
      if (dataType === "steps") for (let m = 0; m < 60; m++) out.push({ startDate: new Date(d.getTime() + (9 * 60 + m) * 60_000).toISOString(), endDate: new Date(d.getTime() + (9 * 60 + m + 1) * 60_000).toISOString(), value: 40, sourceName: "Google Pixel 10", deviceType: "phone" });
      continue;
    }
    if (dataType === "steps") out.push({ startDate: d.toISOString(), endDate: new Date(d.getTime() + 86_340_000).toISOString(), value: 8000, sourceName: "com.sec.android.app.shealth" });
    if (dataType === "totalCalories") out.push({ startDate: d.toISOString(), endDate: new Date(d.getTime() + 600_000).toISOString(), value: 90, sourceName: "com.sec.android.app.shealth" });
    if (["steps", "calories", "distance"].includes(dataType)) {
      for (let m = 0; m < 135; m++) {
        const s = new Date(d.getTime() + (8 * 60 + m * 5) * 60_000);
        out.push({ startDate: s.toISOString(), endDate: new Date(s.getTime() + 60_000).toISOString(), value: 30, sourceName: "samsung SM-A245F", deviceType: "phone" });
      }
    }
  }
  return out.filter((r) => Date.parse(r.startDate) >= start.getTime() && Date.parse(r.startDate) < end.getTime());
};

vi.mock("@capgo/capacitor-health", () => ({
  Health: {
    checkAuthorization: async () => ({ readAuthorized: ["steps", "distance", "workouts", "heartRate", "calories", "totalCalories", "basalCalories", "weight", "bloodPressure", "sleep", "restingHeartRate"] }),
    readSamples: async ({ dataType, startDate, endDate, limit }: { dataType: string; startDate: string; endDate: string; limit: number }) => {
      if (h.quota) throw new Error("android.health.connect.HealthConnectException: API call quota exceeded, availableQuota: 0.31 requested: 1");
      const all = recordsFor(dataType, new Date(startDate), new Date(endDate)).slice(0, limit);
      h.calls += Math.max(1, Math.ceil(all.length / PAGE));
      return { samples: all };
    },
    queryAggregated: async ({ startDate, endDate }: { startDate: string; endDate: string }) => {
      h.calls++;
      if (!h.pixel || h.unlisted) return { samples: [] };
      const samples = [];
      for (let t = Date.parse(startDate); t < Date.parse(endDate); t += 86_400_000) samples.push({ startDate: new Date(t).toISOString(), value: 2400 });
      return { samples };
    },
    queryWorkouts: async () => { h.calls++; return { workouts: [] }; },
  },
}));
vi.mock("./native", () => ({ isNative: true, onAppActive: () => {} }));
vi.mock("./i18n", () => ({ makeT: () => (k: string) => k, loadLang: async () => {} }));
vi.mock("./db", () => ({
  getHealthState: async () => h.state,
  setHealthState: async (s: HealthState) => { h.state = s; },
  getSettings: async () => ({ lang: "uk", sources: { steps: true, exercise: true, weight: true, bp: true, sleep: true } }),
  updateSettings: async () => {},
  changeDays: async (make: (days: object) => { date: string; steps?: number; activeMin?: number }[]) => { const d = make({}); h.saved.push(...d); return d; },
  saveItems: async () => {},
  db: { items: { where: () => ({ equals: () => ({ toArray: async () => [] }) }) } },
}));

// Call counts depend on how much of today has passed; pin the clock to midday so the test doesn't flake after midnight.
vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 10, 18, 12, 0) });

const { pullHealth, QUOTA } = await import("./health");

describe("Health Connect calls per pull", () => {
  beforeEach(() => { h.calls = 0; h.quota = false; h.pixel = false; h.saved = []; h.state = { on: true, lastFullAt: new Date().toISOString() }; });

  it("a day without Samsung Health's records takes Health Connect's merged count", async () => {
    h.pixel = true;
    await pullHealth(3);
    const days = h.saved.filter((d) => d.steps);
    expect(days.length).toBeGreaterThanOrEqual(2);
    expect(days.every((d) => d.steps === 2400 && d.activeMin === 60)).toBe(true);
  });

  it("and without a merged count, the records themselves, like the widget", async () => {
    h.pixel = h.unlisted = true;
    await pullHealth(1);
    h.unlisted = false;
    expect(h.saved.at(-1)).toMatchObject({ steps: 2400, activeMin: 60 });
  });

  it("a week costs a handful of calls", async () => {
    await pullHealth(7);
    expect(h.calls).toBeLessThanOrEqual(12);
    expect(h.state?.lastError).toBeUndefined();
  });

  it("coming back to the app within the hour reads only today and yesterday", async () => {
    h.state = { ...h.state!, lastRecentAt: new Date().toISOString() };
    await pullHealth();
    expect(h.calls).toBeLessThanOrEqual(9);
    h.calls = 0;
    // An hour later the week is looked through too.
    h.state = { ...h.state!, lastRecentAt: new Date(Date.now() - 2 * 3600_000).toISOString() };
    await pullHealth();
    expect(h.calls).toBeGreaterThan(9);
    expect(h.calls).toBeLessThanOrEqual(21);
  });

  it("30 days stays far below the old ~200", async () => {
    await pullHealth(30);
    expect(h.calls).toBeLessThanOrEqual(40);
  });

  it("a year of history stays in the hundreds, not thousands", async () => {
    await pullHealth(365);
    expect(h.calls).toBeLessThanOrEqual(400);
  });

  it("a quota refusal stops the pull and pauses automatic ones", async () => {
    h.quota = true;
    await pullHealth(7);
    expect(h.state?.lastError).toBe(QUOTA);
    expect(Date.parse(h.state!.pausedUntil!)).toBeGreaterThan(Date.now());
    h.quota = false;
    await pullHealth(); // automatic: waits
    expect(h.calls).toBe(0);
    await pullHealth(2); // pressed by hand: tries
    expect(h.calls).toBeGreaterThan(0);
    expect(h.state?.lastError).toBeUndefined();
  });
});
