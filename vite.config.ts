/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Recharts alone is ~590 kB minified (165 kB gzip); it is cached in its own chunk.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // Separate long-lived vendor chunks for better caching.
        manualChunks: {
          supabase: ["@supabase/supabase-js"],
          charts: ["recharts"],
        },
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
