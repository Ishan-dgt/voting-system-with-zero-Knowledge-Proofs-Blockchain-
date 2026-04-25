import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: "http://localhost:5000",
        changeOrigin: true,
      },
    },
  },
  // Required for snarkjs/ffjavascript WASM support
  optimizeDeps: {
    exclude: ["snarkjs"],
  },
  build: {
    rollupOptions: {
      external: [],
    },
    target: "esnext",
  },
  define: {
    global: "globalThis",
  },
});
