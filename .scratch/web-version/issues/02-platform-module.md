# Choose the platform at build time

Status: closed

## What

The pages get their adapters from `#platform` instead of importing Tauri modules by name. The learner sees no difference.

Spec: section 1, without `Credit` and `creditFor` (issue 04), and `editing` from section 4.

## Changes

- `platform.config.js`, the conditions in `vite.config.js`, and `imports` in `package.json`. The `luckentext-web` entry comes in issue 03, with the module it points to.
- `src/lib/platform/platform.ts` and `src/lib/platform/desktop.ts`. `importArticle` joins today's `pickDeclFile` and `importDeclFile`.
- Both pages use `platform`. Sources shows "Add File" and "Delete" only when `platform.editing` is not null, and still refreshes after a failed import or deletion.
- `docs/adr/0004-…`: the platform is chosen at build time through subpath import conditions. Reasons and rejected options are in [research.md, section 4](../research.md#4-ways-to-inject-the-adapters).

## Acceptance criteria

- No file in `src/routes/` or `src/lib/components/` imports a `*.tauri` module.
- `PLATFORM=nope npm run build` stops with a message naming the allowed values. So does `PLATFORM=web` with `TAURI_ENV_PLATFORM` set, saying that the Tauri CLI cannot build the web version.
- In the desktop app, both pages show the learner's Articles and Progress as before, the file picker opens, and cancelling it changes nothing. This runs on the learner's real data, so do not import or delete anything there.
- `npm test` and `npm run check` pass.

## Comments

Not yet checked by hand in the desktop app: the file picker, and that both pages show the learner's Articles and Progress as before. Both pages were seen to load in a build with a separate data directory. Cancelling the picker now also refreshes the list, since `importArticle` does not say whether the learner cancelled.
