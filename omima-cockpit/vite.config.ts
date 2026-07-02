import { defineConfig } from "vite";

export default defineConfig({
  // Relative base so dist/ can be opened from any origin (file://,
  // npx serve, python -m http.server) without breaking asset URLs.
  // PWA service worker still requires a real http(s) origin to register,
  // but the app itself loads from file:// — which is what the user
  // needs for design review.
  base: "./",
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "esnext",
    minify: "esbuild",
  },
});
