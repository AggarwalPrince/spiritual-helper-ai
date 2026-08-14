import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // In dev, the frontend runs on 5173 and the backend on 5000. This proxy
    // forwards any /api/* call to the backend, so the frontend code can just
    // use relative fetch("/api/...") calls both in dev AND in production
    // (where Express serves the built frontend itself, so it's same-origin).
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true
      }
    }
  }
});
