import stylex from "@stylexjs/unplugin";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: "./",
  plugins: [
    stylex.vite({
      dev: command === "serve",
      useCSSLayers: true,
      unstable_moduleResolution: {
        type: "commonJS",
        rootDir: import.meta.dirname,
      },
    }),
  ],
  server: {
    port: 5173,
  },
  build: {
    target: "es2022",
    outDir: "dist",
    assetsInlineLimit: 0,
  },
  optimizeDeps: {
    exclude: ["ghostty-web"],
  },
}));
