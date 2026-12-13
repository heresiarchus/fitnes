import { describe, expect, it } from "vitest";
import { shareAllDiary } from "./diaryShare";
import type { Item } from "./types";

const at = "2026-11-20T10:00:00.000Z";
const diary = (id: string, share: boolean, extra: Partial<Item> = {}) =>
  ({ id, kind: "diary", date: "2026-11-20", event: "прогулявся", share, createdAt: at, updatedAt: at, ...extra }) as Item;

describe("shareAllDiary", () => {
  it("switches on every unshared live diary entry, 1 ms newer", () => {
    const out = shareAllDiary([diary("a", false), diary("b", true), diary("c", false, { deleted: true }),
      { id: "t", kind: "task", title: "x", updatedAt: at } as Item]);
    expect(out.map((i) => i.id)).toEqual(["a"]);
    expect(out[0].share).toBe(true);
    expect(out[0].updatedAt).toBe("2026-11-20T10:00:00.001Z");
    expect(out[0].event).toBe("прогулявся");
  });
  it("gives every device the same version, older than a later choice by hand", () => {
    const [a] = shareAllDiary([diary("a", false)]);
    const [b] = shareAllDiary([diary("a", false)]);
    expect(a.updatedAt).toBe(b.updatedAt);
    expect(a.updatedAt < new Date().toISOString()).toBe(true);
  });
});
