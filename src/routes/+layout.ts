// There is no Node.js server to do proper SSR, so pages render in the browser only.
// Prerendering still writes a file for each route, an empty page that starts the app,
// so that GitHub Pages finds /sources.
// See: https://svelte.dev/docs/kit/single-page-apps
// See: https://v2.tauri.app/start/frontend/sveltekit/ for more info
export const ssr = false;
export const prerender = true;
