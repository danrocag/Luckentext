# 4. The platform is chosen at build time

Date: 2026-12-30
Status: Accepted

## Context

The app is to be published as a static web version too, built from the same code as the desktop app. The two differ in where Articles and Progress are stored, how messages are shown, and whether the learner can import and delete Articles. The pages imported the Tauri adapters by name, so something has to choose the adapters instead.

The web version should contain no Tauri code, both versions should be type-checked together, and a build for a wrong or missing target should fail rather than quietly produce the other version.

## Decision

- Pages import one object, `platform`, from `#platform`. Its type, `Platform`, is in `src/lib/platform/platform.ts`, with one module per platform beside it.
- `#platform` is a [subpath import](https://nodejs.org/api/packages.html#subpath-imports) in `package.json` with one condition per platform and no `default`. `vite.config.js` sets the condition from the environment variable `PLATFORM`, which `platform.config.js` reads and checks. It is `desktop` when unset.
- What only some platforms can do is a part of `Platform` that may be null. `editing` is null where the Articles are fixed, and the Sources page then leaves out "Add File" and "Delete".

Rejected:

- **`kit.alias`** to a file per platform. It is deprecated in SvelteKit 3, and it writes the current target into the generated `tsconfig.json`, so the editor would follow whichever version was built last.
- **A build-time constant with static imports, or `isTauri()` at runtime.** Both put Tauri code into the web version.
- **A build-time constant with dynamic imports.** A wrong target silently picks the other branch.
- **Switching on `TAURI_ENV_PLATFORM`.** The Tauri CLI sets it only for the commands it runs, so a plain `npm run dev` would not have it. It is used only to stop the Tauri CLI from building the web version.
- **A page per platform, or an editable store whose methods throw on the web.** The first duplicates the list, the second undoes the split of [ADR-0003](0003-progress-separate-from-articles.md).

The measurements are in [the research for the web version](../../.scratch/web-version/research.md#4-ways-to-inject-the-adapters).

## Consequences

- The other platform's module is never resolved, so none of its code can reach the bundle. This does not depend on tree-shaking.
- TypeScript always reads `desktop.ts` for `#platform`, through the `types` condition. That is safe only while every platform module exports exactly `platform: Platform` and nothing else.
- Setting conditions replaces Vite's defaults, so `vite.config.js` lists them again, once for the browser and once for the server build, which Vitest uses too.
- No file in `src/routes/` or `src/lib/components/` imports a `*.tauri` or `*.web` module.
