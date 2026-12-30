import tailwindcss from "@tailwindcss/vite";
import { defaultClientConditions, defaultServerConditions, defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
// @ts-expect-error type error without @types/node package
import process from "node:process";
import { target } from "./platform.config.js";

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [tailwindcss(), sveltekit()],

  // Decides which module `#platform` means; see "imports" in package.json.
  // Setting conditions replaces Vite's defaults, so they are listed again, and
  // the server build and Vitest read only the `ssr` list.
  resolve: { conditions: [...defaultClientConditions, `luckentext-${target}`] },
  ssr: { resolve: { conditions: [...defaultServerConditions, `luckentext-${target}`] } },

  // `dev` and `dev:web` can run at the same time, and each would delete the
  // other's prepared dependencies from a shared folder.
  cacheDir: `node_modules/.vite/${target}`,

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    // The web version has its own port, so it can run beside `tauri dev`.
    port: target === "web" ? 5173 : 1420,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
