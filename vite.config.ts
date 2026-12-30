import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  // background.html is opened by the Android app without a screen; see src/background.ts.
  build: { rolldownOptions: { input: ["index.html", "background.html"] } },
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Fitnes — журнал руху й ваги",
        short_name: "Fitnes",
        description: "Журнал тренувань, ваги, кроків і звіти. Дані зберігаються на пристрої.",
        lang: "uk",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#e9edee",
        theme_color: "#e9edee",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // The widget for GNOME is a file to download, not a page of the app.
        navigateFallbackDenylist: [/\.zip$/]
      }
    })
  ]
});
