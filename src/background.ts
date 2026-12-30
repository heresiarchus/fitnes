import { registerPlugin } from "@capacitor/core";
import { refreshAll, type RefreshResult } from "./refresh";

/** The entry of background.html: does the round and tells the phone how it went, so the phone can close the page. */
const Phone = registerPlugin<{ done(r: RefreshResult): Promise<void> }>("FitnesBackground");

void refreshAll()
  .catch((e: unknown): RefreshResult => ({ error: (e as Error)?.message || "error" }))
  .then((r) => Phone.done(r));
