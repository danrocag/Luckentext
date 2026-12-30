# The web version, run locally

Status: closed
Blocked by: 02 (implemented)

## What

`npm run dev:web` serves a working web version with the Papageien Article: the learner can practise and see Progress, and cannot import or delete.

Spec: sections 2 and 3, and the licence notice in the README from section 5.

## Changes

- `scripts/vite-web.js`, the helper that makes the web commands work on Windows too, and the scripts `dev:web` and `build:web`.
- `gh_pages_static/articles/papageien.decl`: a copy of `db/papageien.decl` from the app data directory (`~/Library/Application Support/com.danr6.luckentext/`). Only read there.
- `src/lib/articles.web.ts` (both adapters), `src/lib/notices.web.ts`, `src/lib/platform/web.ts`, and the `luckentext-web` entry in `package.json`.
- `README.md`: the Articles in the repo, including the two Mittelalter samples, are adapted from German Wikipedia and are under CC BY-SA 4.0, with links to the source articles and the licence. The Article must not reach the public repo without this notice, so both go into the same commit.

## Acceptance criteria

- Tests cover: every file in `gh_pages_static/articles/` is a valid Article; its ref is its file name; Progress is written under `luckentext:progress:papageien.decl` and read back; removing it leaves other keys alone; an exception from `localStorage` comes through. Vitest has no DOM here, so `localStorage` is a fake.
- In a browser with `npm run dev:web`: completing a Sentence raises the percentage in Sources, and it is still there after a reload. "Add File" and "Delete" are absent.
- After `npm run build:web`, no file in the output contains `tauri` or `plugin:`, apart from the unused `tauri.svg`.
- `npm test` and `npm run check` pass.
