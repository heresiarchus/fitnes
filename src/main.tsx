import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource-variable/onest";
import "./styles.css";
import { runMigrations } from "./db";
import { desktopSignIn } from "./desktop";
import { cloudSync, startCloudSync } from "./cloud/sync";
import { retireOldCopy } from "./sync/oldCopy";
import { startAutoSheets } from "./sync/sheets";
import { startAutoHealth } from "./health";
import { startUsage } from "./usage";

const desktop = desktopSignIn(location.search);
if (desktop) location.replace(desktop); else start();

function start() {
  // Ask the browser not to evict our IndexedDB data under storage pressure.
  navigator.storage?.persist?.().catch(() => {});

  void runMigrations();
  startCloudSync(() => void retireOldCopy(cloudSync));
  startAutoSheets();
  startAutoHealth();
  startUsage();

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
