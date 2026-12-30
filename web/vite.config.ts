import path from "node:path";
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
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        docs: path.resolve(import.meta.dirname, "docs/index.html"),
      },
    },
  },
  optimizeDeps: {
    exclude: ["ghostty-web"],
  },
}));
