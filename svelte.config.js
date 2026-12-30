// Tauri and GitHub Pages only serve files: there is no Node.js server to do proper SSR.
// So adapter-static writes one page per route, and a fallback that starts the app at any
// other address. Tauri falls back to index.html, GitHub Pages to 404.html.
// See: https://svelte.dev/docs/kit/single-page-apps
// See: https://v2.tauri.app/start/frontend/sveltekit/ for more info
import process from "node:process";
import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { target } from "./platform.config.js";

const web = target === "web";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    // On desktop the fallback replaces the page of "/", and the build warns about it.
    // That is intended: both only start the app.
    adapter: web
      ? adapter({ pages: "build/web", fallback: "404.html" })
      : adapter({ pages: "build/desktop", fallback: "index.html" }),
    paths: {
      // Where the site is served, such as "/Luckentext". No slash at the end.
      base: web ? (process.env.BASE_PATH ?? "") : "",
    },
  },
};

export default config;
