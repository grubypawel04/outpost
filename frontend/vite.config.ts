import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Zbudowany klient trafia do app/client i jest serwowany przez FastAPI (Python nie potrzebuje Node).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: "../app/client", emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { port: 5173, proxy: { "/api": "http://localhost:8000" } },
});
