# Links and favicon

Status: ready-for-agent

## What

The sidebar links work under any base path, and the favicon exists.

Spec: section 4 (sidebar) and section 6 (favicon).

## Changes

- `src/lib/app-sidebar.svelte`: both links go through `resolve` from `$app/paths`. The installed version needs the leading slash: `resolve("/sources")`, not `resolve("sources")`.
- `static/favicon.png`: a copy of `src-tauri/icons/32x32.png`.

## Acceptance criteria

- Both links work from both pages in `npm run dev`, and `/favicon.png` is served.
- `npm test` and `npm run check` pass.
