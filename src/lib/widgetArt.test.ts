/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { outline, widgetArt } from "./widgetArt";

const read = (f: string) => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
const art = widgetArt(read("src/styles.css").replace(/@import "\.\/(.+?)";/g, (_, f: string) => read("src/" + f)));
/** One drawing or one set of colours a line, so that a change can be read. */
const text = JSON.stringify(art, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_m, x: string) => `[${x.replace(/\s*\n\s*/g, "")}]`).replace(/\{\s+([^[\]{}]*?)\s+\}/g, (_m, x: string) => `{${x.replace(/\s*\n\s*/g, "")}}`) + "\n";

describe("drawings for the widgets", () => {
  // After a change of the little man, the seasons or their colours: npx vitest run --update
  it("are those of the app", async () => {
    expect(JSON.parse(text)).toEqual(JSON.parse(JSON.stringify(art)));
    await expect(text).toMatchFileSnapshot("../../android/app/src/main/res/raw/scene.json");
  });

  it("turn every kind of outline into lines and curves", () => {
    expect(outline("M1 2h3v4l-1-.5z")).toBe("M 1 2 L 4 2 L 4 6 L 3 5.5 Z");
    expect(outline("m1 1 2 0a1 1 0 0 1 1 1", [2, 0, 0, 2, 10, 0])).toBe("M 12 2 L 16 2 C 17.1 2 18 2.9 18 4");
    expect(outline("M0 0Q3 3 6 0")).toBe("M 0 0 C 2 2 4 2 6 0");
    expect(outline("M0 0c1 0 2 1 2 2s1 2 2 2")).toBe("M 0 0 C 1 0 2 1 2 2 C 2 3 3 4 4 4");
  });

  it("have a colour for everything in every sky", () => {
    const used = new Set([...Object.values(art.art), ...Object.values(art.figures).flatMap((f) => Object.values(f).filter((x) => typeof x !== "string"))].flat().flatMap(([, fill, stroke]) => [fill, stroke]).filter((c) => c && !c.startsWith("#")));
    for (const phases of Object.values(art.colours)) for (const seasons of Object.values(phases)) for (const c of Object.values(seasons)) for (const name of used) expect(c[name], name).toMatch(/^[0-9a-f]{8}$/);
  });
});
