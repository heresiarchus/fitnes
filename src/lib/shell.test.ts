/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES } from "./types";

const read = (f: string) => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
const css = read("src/styles.css");
const rule = (selector: string, has: string) => {
  let i = -1;
  while ((i = css.indexOf(selector + " {", i + 1)) >= 0) { const body = css.slice(i, css.indexOf("}", i)); if (body.includes(has)) return body; }
  throw new Error("no rule " + selector);
};
const value = (body: string, name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(body)?.[1].trim() ?? "";

describe("colours the Android app repeats", () => {
  it("start screen: the background of every style", () => {
    const xml = read("android/app/src/main/res/values/colors.xml"), themes = read("android/app/src/main/res/values/splash.xml"), night = read("android/app/src/main/res/values-night/colors.xml");
    for (const p of PALETTES) {
      const light = value(rule(p === "mint" ? ":root" : `:root[data-palette="${p}"]`, "--bg:"), "--bg");
      const dark = value(rule(p === "mint" ? ':root[data-theme="dark"]' : `:root[data-theme="dark"][data-palette="${p}"]`, "--bg:"), "--bg");
      expect(xml).toContain(`<color name="bg_${p}_light">${light.toUpperCase()}</color>`);
      expect(xml).toContain(`<color name="bg_${p}_dark">${dark.toUpperCase()}</color>`);
      expect(night).toContain(`name="bg_${p}"`);
      for (const end of ["", "_light", "_dark"]) expect(themes).toContain(`name="Splash_${p}${end}"`);
    }
  });

  it("widget: the sky at every time of day", () => {
    const java = read("android/app/src/main/java/app/fitnes/journal/Sky.java");
    const hex = (v: string) => {
      if (v === "transparent") return "0x00000000";
      if (v.startsWith("#")) { const h = v.slice(1); return "0xff" + (h.length === 3 ? [...h].map((c) => c + c).join("") : h); }
      const [r, g, b, , a] = v.replace(/^rgb\(|\)$/g, "").split(/[ ]+/).map((x) => (x === "/" ? NaN : Number(x)));
      return "0x" + [Math.round(a * 255), r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
    };
    const names = ["--k1", "--k2", "--sun", "--cl", "--h1", "--h2", "--h3", "--tr", "--hi", "--band"];
    const skies = [...css.matchAll(/^((?::root\[data-theme="dark"\] )?\.sky-(?:morning|day|evening|night)) \{([^}]*)\}/gm)].filter((m) => m[2].includes("--k1"));
    expect(skies.length).toBe(6);
    for (const [, name, body] of skies) expect(java, name).toContain(names.map((n) => hex(value(body + ";", n))).join(", "));
  });
});
