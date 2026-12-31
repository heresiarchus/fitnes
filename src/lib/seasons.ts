import type { Season } from "./scene";

/** Drawings of what grows, stands and flies; `Seasons.tsx` has the pictures themselves. */
export type SeasonArt =
  | "fir" | "firLights" | "snowman" | "sunflower" | "crane"
  | "blossom" | "blossomPale" | "leafy" | "gold" | "goldPale" | "rust"
  | "budRose" | "budLemon" | "budWhite" | "leafGold" | "leafAmber" | "leafRust"
  | "snow0" | "snow1" | "snow2" | "snow3" | "petal0" | "petal1" | "airGold" | "airAmber" | "airRust" | "firefly";

/** `x` is a share of the width; what `y` means depends on the list. `s` size, `r` turn in degrees. */
export interface Place { x: number; y: number; s: number; r?: number; art: SeasonArt; /** Start of the movement, s. */ delay?: number }

/** A picture lower than this is a strip: smaller things, fewer of them. */
export const LOW = 150;

/** The same "random" places every time. */
function places(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const HILL: Record<Season, [x: number, size: number, art: SeasonArt][]> = {
  winter: [[0.34, 0.8, "fir"], [0.41, 1.15, "firLights"], [0.955, 0.95, "fir"]],
  spring: [[0.33, 1, "blossom"], [0.42, 0.75, "blossomPale"], [0.955, 0.9, "blossom"]],
  summer: [[0.36, 0.95, "leafy"], [0.955, 0.85, "leafy"]],
  autumn: [[0.33, 1, "gold"], [0.42, 0.75, "goldPale"], [0.955, 0.9, "rust"]],
};
/** What stands on the nearer hill, behind the path, never in the person's way. `y`: px below the hill's edge. */
export function onHill(season: Season, low: boolean, lights?: boolean, bare?: boolean): Place[] {
  return HILL[season].filter(([x]) => !bare || x > 0.6).map(([x, s, art]) => ({ x, y: 3, s: s * (low ? 0.55 : 1), art: art === "firLights" && !lights ? "fir" : art }));
}

const SUNFLOWERS = [[0.52, 34, 0.7], [0.6, 42, 0.95], [0.67, 38, 0.8], [0.74, 48, 1.05], [0.81, 42, 0.85], [0.88, 50, 1.05], [0.95, 44, 0.9]];
/** In front of the path, where the ground is wide: only on the tall picture. `y`: px below the path. */
export function inFront(season: Season): Place[] {
  if (season === "summer") return SUNFLOWERS.map(([x, y, s]) => ({ x, y, s, art: "sunflower" }));
  if (season === "winter") return [{ x: 0.72, y: 40, s: 1, art: "snowman" }];
  const spring = season === "spring", r = places(spring ? 7 : 11), arts: SeasonArt[] = spring ? ["budRose", "budLemon", "budWhite"] : ["leafGold", "leafAmber", "leafRust"];
  return Array.from({ length: 16 }, (_, i) => { const x = 0.42 + r() * 0.56, y = 14 + r() * 34; return { x, y, s: 1, art: arts[i % 3], ...(spring ? {} : { r: Math.round(r() * 90) }) }; });
}

/** Snow, petals and leaves in the air, cranes on their way, fireflies. `y` is a share of the height. */
export function inAir(season: Season, low: boolean, night: boolean, bare?: boolean): Place[] {
  // On the left it starts below the words that lie over the sky.
  const r = places(5), top = (x: number) => (x < 0.66 ? 0.6 : 0.36);
  const fall = (n: number, art: (i: number) => SeasonArt, turn = 0): Place[] => Array.from({ length: n }, (_, i) => {
    const x = bare ? 0.6 + r() * 0.4 : r(), y = top(x) + r() * (0.94 - top(x));
    return { x, y, s: low ? 0.75 : 1, art: art(i), delay: -(r() * 5).toFixed(1), ...(turn ? { r: i * turn } : {}) };
  });
  if (season === "winter") return fall(low ? 14 : 34, (i) => (["snow0", "snow1", "snow2", "snow3"] as const)[i % 4]);
  if (season === "spring") return night ? [] : fall(low ? 4 : 9, (i) => (i % 2 ? "petal1" : "petal0"), 37);
  if (season === "summer") return night ? Array.from({ length: low ? 3 : 7 }, (_, i) => ({ x: 0.3 + r() * 0.65, y: 0.62 + r() * 0.2, s: 1, art: "firefly" as const, delay: i * 0.5 })) : [];
  // On a low strip the left half is for the words and the stamp.
  const cranes: Place[] = night ? [] : [low ? { x: 0.7, y: 0.2, s: 0.6, art: "crane" } : { x: 0.45, y: 0.58, s: 0.95, art: "crane" }];
  return [...cranes, ...fall(low ? 4 : 9, (i) => (["airGold", "airAmber", "airRust"] as const)[i % 3], 41)];
}
