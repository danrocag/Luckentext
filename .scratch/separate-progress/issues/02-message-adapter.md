# Message adapter and file picker

Status: ready-for-agent

## What

The pages stop calling Tauri directly. Errors look the same as before.

Spec: section 5.

## Changes

- The `Notices` type and its Tauri implementation, in a module of its own.
- `src/lib/articles.tauri.ts`: `pickDeclFile`, with the filter the Sources page uses today.
- `src/routes/+page.svelte` and `src/routes/sources/+page.svelte` use both.

Do not add platform detection or a build switch.

## Acceptance criteria

- No file in `src/routes/` imports `@tauri-apps/*`.
- In the desktop app, importing an invalid file still shows a native error message, and `confirm` shows a native dialog without a permission error.
- `npm test` and `npm run check` pass.
