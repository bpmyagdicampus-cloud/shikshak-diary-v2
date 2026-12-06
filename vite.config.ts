import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "शिक्षक डायरी (Shikshak Diary)",
        short_name: "शिक्षक डायरी",
        description: "Teacher and campus management diary",
        lang: "ne",
        start_url: "/",
        scope: "/",
        display: "standalone",
        theme_color: "#4f46e5",
        background_color: "#f8fafc",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        runtimeCaching: [
          // Supabase डाटा कहिल्यै cache नहुने: पुरानो डाटा देखिने जोखिम हटाउन
          { urlPattern: ({ url }) => url.hostname.endsWith(".supabase.co"), handler: "NetworkOnly" },
          { urlPattern: ({ url }) => url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com", handler: "StaleWhileRevalidate", options: { cacheName: "google-fonts" } },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 600,
  },
});
