import { expect, it } from "vitest";
import { loadLang, makeT, spoken } from "./index";

it("English is spoken only once its texts are here", async () => {
  // Words remembered by the language would otherwise stay Ukrainian after the texts came.
  expect(spoken("en")).toBe("uk");
  await loadLang("en");
  expect(spoken("en")).toBe("en");
  expect(makeT(spoken("en"))("an.t.median")).toBe("Median");
});
