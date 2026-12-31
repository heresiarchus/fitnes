/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dayPhase } from "./date";
import { poseOf } from "./scene";
import { type Palette, PALETTES } from "./types";

const read = (f: string) => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
/** The stylesheet with its parts put in place. */
const css = read("src/styles.css").replace(/@import "\.\/(.+?)";/g, (_, f: string) => read("src/" + f));
const rule = (selector: string, has: string) => {
  let i = -1;
  while ((i = css.indexOf(selector + " {", i + 1)) >= 0) { const body = css.slice(i, css.indexOf("}", i)); if (body.includes(has)) return body; }
  throw new Error("no rule " + selector);
};
const value = (body: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1].trim() ?? "";

describe("colours the Android app repeats", () => {
  it("start screen: the background at every time of day", () => {
    const xml = read("android/app/src/main/res/values/colors.xml"), themes = read("android/app/src/main/res/values/splash.xml"), night = read("android/app/src/main/res/values-night/colors.xml");
    for (const p of PALETTES.filter((x: Palette) => x !== "auto")) {
      const light = value(rule(`:root[data-scene="${p}"]`, "--bg:"), "--bg");
      const dark = value(rule(`:root[data-theme="dark"][data-scene="${p}"]`, "--bg:"), "--bg");
      expect(xml).toContain(`<color name="bg_${p}_light">${light.toUpperCase()}</color>`);
      expect(xml).toContain(`<color name="bg_${p}_dark">${dark.toUpperCase()}</color>`);
      expect(night).toContain(`name="bg_${p}"`);
      for (const end of ["", "_light", "_dark"]) expect(themes).toContain(`name="Splash_${p}${end}"`);
    }
  });

  it("widget: it is drawn anew whenever the sky or the little man changes", () => {
    const at = /CHANGES = \{([^}]*)\}/.exec(read("android/app/src/main/java/app/fitnes/journal/Sky.java"))![1].split(",").map(Number);
    const looks = (hour: number) => JSON.stringify([dayPhase(new Date(2026, 8, 16, hour)), ...[{}, { closed: true }, { type: "postduty" as const }, { type: "off" as const }, { afterDuty: true }, { sleepMin: 300 }, { share: 0.5 }, { share: 1 }].flatMap((x) => ["2026-09-16", "2026-09-17", "2026-12-31", "2026-05-02"].map((date) => poseOf({ date, hour, ...x })))]);
    for (let h = 1; h < 24; h++) if (looks(h) !== looks(h - 1)) expect(at, `${h}:00`).toContain(h);
  });
});
