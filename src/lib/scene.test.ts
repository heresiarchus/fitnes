import { describe, expect, it } from "vitest";
import { holidays, poseOf, seasonOf } from "./scene";
import { rangeDates } from "./date";

const at = (hour: number, o: Partial<Parameters<typeof poseOf>[0]> = {}) => poseOf({ date: "2026-12-29", hour, share: 0.4, ...o });

describe("the season", () => {
  it("follows the calendar", () => {
    expect(["2026-12-01", "2027-02-28", "2027-03-01", "2027-05-31", "2027-06-01", "2027-08-31", "2027-09-01", "2027-11-30"].map(seasonOf))
      .toEqual(["winter", "winter", "spring", "spring", "summer", "summer", "autumn", "autumn"]);
  });
  it("lights the fir only around the New Year", () => {
    expect(["2026-12-18", "2026-12-19", "2026-12-31", "2027-01-14", "2027-01-15", "2027-07-01"].map(holidays)).toEqual([false, true, true, true, false, false]);
  });
});

describe("what the person does", () => {
  it("an illness comes before everything, a duty before sleep", () => {
    expect(at(12, { ill: true, type: "duty", closed: true, share: 1 })).toBe("ill");
    expect(at(2, { ill: true })).toBe("ill");
    expect(at(2, { type: "duty" })).toBe("duty");
    expect(at(20, { type: "duty", closed: true })).toBe("duty");
  });
  it("sits by the fire once the day is closed, and sleeps at night", () => {
    expect(at(20, { closed: true })).toBe("fire");
    expect(at(22, { closed: true, share: 1 })).toBe("fire");
    expect(at(23, { closed: true })).toBe("sleep");
    expect(at(4)).toBe("sleep");
    expect(at(5)).not.toBe("sleep");
    expect(at(15, { closed: true })).not.toBe("fire");
  });
  it("sleeps after a duty until the afternoon, unless the day was called something else", () => {
    expect(at(9, { afterDuty: true })).toBe("sleep");
    expect(at(13, { type: "postduty" })).toBe("sleep");
    expect(at(14, { afterDuty: true })).not.toBe("sleep");
    expect(at(9, { afterDuty: true, type: "normal" })).not.toBe("sleep");
  });
  it("celebrates the goal, lifts after strength, rests on a day off", () => {
    expect(at(15, { share: 1, strength: true, type: "off" })).toBe("walk");
    expect(at(15, { strength: true, type: "off" })).toBe("strong");
    expect(at(15, { type: "off" })).toBe("sit");
  });
  it("starts the morning with coffee after a short night, else with a stretch", () => {
    expect(at(8, { share: 0, sleepMin: 300 })).toBe("coffee");
    expect(at(8, { share: 0, sleepMin: 450 })).toBe("stretch");
    expect(at(8, { share: 0 })).toBe("stretch");
  });
  it("on an ordinary day does different things, but doesn't change its mind within the same hours", () => {
    const month = rangeDates("2026-03-01", 30);
    const all = month.flatMap((date) => [9, 13, 19].map((hour) => poseOf({ date, hour, share: 0.4 })));
    expect(new Set(all)).toEqual(new Set(["walk", "look", "wave", "sit"]));
    for (const date of month) expect(poseOf({ date, hour: 11, share: 0.4 })).toBe(poseOf({ date, hour: 16, share: 0.7 }));
  });
});
