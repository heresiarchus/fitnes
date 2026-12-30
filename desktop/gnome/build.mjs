// Puts the widget for GNOME into dist/fitnes-gnome.zip, next to the site: node desktop/gnome/build.mjs [folder]
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url)), root = join(here, "../..");
const dist = resolve(process.argv[2] ?? join(root, "dist")), out = join(dist, "gnome"), zip = join(dist, "fitnes-gnome.zip");
const read = (f) => readFileSync(join(root, f), "utf8");

const NEEDED = /^(hero\.(u\.|left|over|met)|widget\.action|wdg\.(g\.|met|of|week|asOf|busy)|an\.u\.)/;
const texts = (lang) => Object.fromEntries([...read(`src/i18n/${lang}.ts`).matchAll(/^\s*"([^"]+)":\s*("(?:[^"\\]|\\.)*"),/gm)].filter((m) => NEEDED.test(m[1])).map((m) => [m[1], JSON.parse(m[2])]));

/** rrggbb, or rrggbbaa for what can be seen through. */
const hex = (v) => {
  if (v === "transparent") return "00000000";
  if (v.startsWith("#")) return v.slice(1);
  const [r, g, b, a] = v.match(/[\d.]+/g).map(Number);
  return [r, g, b, Math.round(a * 255)].map((n) => n.toString(16).padStart(2, "0")).join("");
};
const sky = { light: {}, dark: {} };
for (const [, dark, phase, body] of read("src/styles.css").matchAll(/^(:root\[data-theme="dark"\] )?\.sky-(\w+) \{([^}]*--k1[^}]*)\}/gm))
  sky[dark ? "dark" : "light"][phase] = Object.fromEntries([...body.matchAll(/--(\w+):\s*([^;]+);/g)].map((m) => [m[1], hex(m[2].trim())]));
if (Object.keys(sky.light).length !== 4 || !texts("uk")["hero.left"]) throw new Error("the app's colours or texts were not found");

rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(out, { recursive: true });
await build({
  root: here, configFile: false, logLevel: "warn", publicDir: false,
  define: { __TEXTS__: JSON.stringify({ uk: texts("uk"), en: texts("en") }), __SKY__: JSON.stringify(sky) },
  build: { outDir: out, emptyOutDir: false, minify: false, target: "es2022", lib: { entry: join(here, "shared.ts"), formats: ["es"], fileName: () => "shared.js" } },
});
for (const f of ["metadata.json", "extension.js", "prefs.js", "account.js", "scene.js", "words.js", "stylesheet.css", "schemas"]) cpSync(join(here, f), join(out, f), { recursive: true });
execFileSync("zip", ["-qr", "-X", zip, "."], { cwd: out });
rmSync(out, { recursive: true });
