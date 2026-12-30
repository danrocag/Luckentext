# Build the static site

Status: closed
Blocked by: 01 (implemented), 03 (implemented)

## What

`npm run build:web` makes a site that works at `/Luckentext/`, and the desktop build no longer shares its output directory.

Spec: section 6.

## Changes

- `svelte.config.js`: adapter options and base path per target.
- `src/routes/+layout.ts`: `prerender = true`.
- `src-tauri/tauri.conf.json`: `frontendDist`.

## Acceptance criteria

- `BASE_PATH=/Luckentext npm run build:web` writes `index.html`, `sources.html` and `404.html` to `build/web`.
- Served under `/Luckentext/` by a local server that acts like GitHub Pages (`/x` serves `x.html`; unknown addresses serve `404.html` with status 404), these work in a browser: opening both pages directly, both sidebar links, `/Luckentext/sources/`, and completing a Sentence.
- `npm run tauri build -- --debug --no-bundle` succeeds, and the built app opens both pages.
- `npm test` and `npm run check` pass.
