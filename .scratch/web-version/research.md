# Research: one codebase, a Tauri app and a GitHub Pages site

Date: 2026-12-30. Nothing here is implemented. It was tried out in a throwaway copy of the repo; [section 6](#6-what-was-tested) has the results.

**The [spec](spec.md) decides what to build** and differs from this document in three places: Articles are bundled eagerly from `gh_pages_static/articles/`, a small script replaces `cross-env`, and `Platform` gains `creditFor`.

Versions: `@sveltejs/kit` 2.70.3, `adapter-static` 3.0.10, `vite` 8.3.4, `vitest` 5.1.0, `@tauri-apps/cli` 2.12.3, `tauri` crate 2.12.4. **The SvelteKit website now documents version 3.** Where that differs from the installed version, it is noted.

## 1. Recommendation

Both apps are the same `vite build`, run with a different value of one environment variable, `PLATFORM=desktop|web`. That variable decides three things:

| | desktop | web |
|---|---|---|
| which module `#platform` means | `src/lib/platform/desktop.ts` | `src/lib/platform/web.ts` |
| base path | none | `/Luckentext` |
| output | `build/desktop`, fallback `index.html` | `build/web`, fallback `404.html` |

Pages import one object, `platform`, from `#platform`. The swap uses a standard feature of `package.json`, [subpath imports with conditions](https://nodejs.org/api/packages.html#subpath-imports):

```jsonc
// package.json
"imports": {
  "#platform": {
    "types": "./src/lib/platform/desktop.ts",              // read by TypeScript only
    "luckentext-desktop": "./src/lib/platform/desktop.ts",
    "luckentext-web": "./src/lib/platform/web.ts"          // no "default": a missing target is an error
  }
}
```

```js
// platform.config.js, used by vite.config.js and svelte.config.js
export const target = process.env.PLATFORM ?? "desktop";
if (target !== "desktop" && target !== "web") throw new Error(`PLATFORM must be "desktop" or "web", not "${target}".`);
if (target === "web" && process.env.TAURI_ENV_PLATFORM) throw new Error("The web version cannot be built by the Tauri CLI.");

// vite.config.js: both lines are needed, see section 4
resolve: { conditions: [...defaultClientConditions, `luckentext-${target}`] },
ssr: { resolve: { conditions: [...defaultServerConditions, `luckentext-${target}`] } },

// svelte.config.js
adapter: web ? adapter({ pages: "build/web", fallback: "404.html" })
             : adapter({ pages: "build/desktop", fallback: "index.html" }),
paths: { base: web ? (process.env.BASE_PATH ?? "") : "" },
```

```ts
// src/lib/platform/platform.ts: the contract both modules are annotated with
export type Platform = {
    articles: ArticleStore;
    notices: Notices;
    editing: Editing | null;   // null where the Articles are fixed
};
export type Editing = {
    importArticle(): Promise<void>;               // pick a file, then import it
    deleteArticle(ref: ArticleRef): Promise<void>;
};
```

Why this one:

- No Tauri code reaches the web bundle, because the desktop module is never resolved at all. It does not depend on tree-shaking.
- `npm run check` checks **both** platforms in one run, with the current `tsconfig.json`.
- A wrong or missing target stops the build.
- SvelteKit 3 deprecates its own `alias` option [in favour of subpath imports](https://svelte.dev/docs/kit/@sveltejs-kit-vite#alias), and replaces `$lib` with [a `#lib` subpath import](https://svelte.dev/docs/kit/$lib).

## 2. How the two builds work

**Shared part.** `vite build` compiles the app, then runs the SvelteKit adapter. `adapter-static` empties its output directory and writes the client files, any prerendered pages and, if configured, a fallback page (`node_modules/@sveltejs/adapter-static/index.js`). Without a fallback, every route must be prerenderable or the build fails (same file, lines 10–12).

- **Fallback**: an HTML shell that starts the app and routes in the browser. It always uses absolute asset paths ([docs](https://svelte.dev/docs/kit/single-page-apps)), so it only works at the base path it was built for.
- **Prerender**: one HTML file per route. With `ssr = false`, as here, each file is [an empty shell](https://svelte.dev/docs/kit/page-options#ssr), not rendered content. That is enough for us: the URL then exists as a real file.

**Tauri.**

1. `tauri build` runs `beforeBuildCommand`, then checks that `frontendDist` exists, then compiles the Rust app ([build.rs](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.3/crates/tauri-cli/src/build.rs)).
2. `tauri dev` runs `beforeDevCommand` and loads `devUrl`, the Vite dev server. `frontendDist` is only served if there is no `devUrl` ([dev.rs](https://github.com/tauri-apps/tauri/blob/tauri-cli-v2.12.3/crates/tauri-cli/src/dev.rs)).
3. The CLI passes `TAURI_ENV_PLATFORM`, `_ARCH`, `_FAMILY`, `_TARGET_TRIPLE`, `_PLATFORM_VERSION` and, for debug builds, `TAURI_ENV_DEBUG` to those hook commands ([docs](https://github.com/tauri-apps/tauri/blob/dev/crates/tauri-cli/ENVIRONMENT_VARIABLES.md)). A plain `npm run dev`, `npm run check` or Vitest does not get them, so they make a good safety check but a poor switch.
4. In the built app, a request for `/sources` tries `sources`, `sources.html`, `sources/index.html`, then `index.html` ([manager/mod.rs, `get_asset`](https://github.com/tauri-apps/tauri/blob/tauri-v2.12.3/crates/tauri/src/manager/mod.rs)). Tauri therefore works with either a fallback or prerendered files.

**GitHub Pages.** It serves a directory of files. There are [two ways to publish](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site):

- **Actions (recommended)**: a workflow builds the site and uploads it as an artifact. No build output in git, and no `.nojekyll`.
- **Branch**: commit the build output to a branch. This needs an empty `.nojekyll` file ([SvelteKit docs](https://svelte.dev/docs/kit/adapter-static#GitHub-Pages)).

## 3. GitHub Pages and this app

The site will be at `https://danrocag.github.io/Luckentext/`, because project sites are served [under the repo name](https://svelte.dev/docs/kit/adapter-static#GitHub-Pages). **The path is case-sensitive**: on a live Pages site, `/pdf.js/` answers 200 and `/PDF.js/` 404. `/luckentext/` will presumably not work. Renaming the repo changes the address.

Other behaviour, checked against live Pages sites: `/x` serves `x.html` with status 200, `/x/` does not, and unknown URLs get a 404 status.

### What breaks in the current code

| Where | Problem | Fix |
|---|---|---|
| `src/lib/app-sidebar.svelte`, `url: "/"` | Leaves the site and goes to the root of `github.io`. Confirmed in the browser. | `resolve("/")` from `$app/paths` |
| `src/lib/app-sidebar.svelte`, `url: "sources"` | Works, but only because it is relative and both pages are at the same depth. | `resolve("/sources")` |
| `src/app.html`, `favicon.png` | **The file does not exist**; `static/` only has `tauri.svg`. Harmless today, but prerendering turns it into a build error: `404 /favicon.png (linked from /)`. | Add the icon, e.g. from `src-tauri/icons/` |

There are no other links, `fetch` calls or `goto` calls. SvelteKit handles its own scripts, styles and fonts.

The installed `resolve` requires a leading slash and throws without one (`kit/src/runtime/app/paths/client.js`). The version 3 docs also allow paths without one.

### Prerender, with 404.html as a safety net

Add `export const prerender = true` to `+layout.ts` and keep `ssr = false`. `/` and `/sources` become real files with status 200. `404.html` catches the rest, including `/sources/`, which the app then corrects to `/sources`. With only a `404.html`, `/sources` would work but answer with status 404.

On desktop this only adds a build warning that the fallback overwrites the prerendered `index.html`. The result is the same page as today.

### Workflow

Based on the [SvelteKit example](https://svelte.dev/docs/kit/adapter-static#GitHub-Pages), which uses newer action versions than GitHub's own docs:

```yaml
on:
  push: { branches: [main] }
  workflow_dispatch:
permissions: { contents: read, pages: read }
concurrency: { group: pages, cancel-in-progress: false }
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npm run check && npm test
      - id: pages
        uses: actions/configure-pages@v6
      - run: npm run build:web
        env: { BASE_PATH: "${{ steps.pages.outputs.base_path }}" }
      - uses: actions/upload-pages-artifact@v5
        with: { path: build/web }
  deploy:
    needs: build
    runs-on: ubuntu-latest
    permissions: { pages: write, id-token: write }
    environment: { name: github-pages, url: "${{ steps.d.outputs.page_url }}" }
    steps:
      - id: d
        uses: actions/deploy-pages@v5
```

`deploy-pages` [needs both write permissions](https://github.com/actions/deploy-pages#security-considerations). `configure-pages` takes the base path from the address GitHub reports for the site ([source](https://github.com/actions/configure-pages/blob/main/src/index.js)), so it is not hardcoded. Pages is currently off for this repo; it has to be turned on once under Settings → Pages → Source: GitHub Actions.

## 4. Ways to inject the adapters

| Option | Tauri code in web bundle | TypeScript | Wrong target |
|---|---|---|---|
| **`imports` conditions** | none | Checks both modules in one run. Config never changes. | Build error |
| `kit.alias` to a file per platform | none (identical size) | Works, but see below | Error only if we write one |
| Constant + **dynamic** import | none | Works; needs a declared global | Silently picks the other branch |
| Constant + **static** imports | **yes, +25 kB** | Works; needs a declared global | Silently picks the other branch |
| `isTauri()` at runtime | **yes, +28 kB** (as separate chunks) | Works | Cannot happen |
| Resolver plugin or `resolve.extensions` | not tested | Does not know about Vite plugins (inference) | Depends on the plugin |

- **`kit.alias`** is the runner-up, and is less setup. Its drawbacks: it is deprecated in SvelteKit 3, and SvelteKit writes the current target into `.svelte-kit/tsconfig.json`. After a web build, the editor resolves `$platform` to the web module until the next sync.
- **Static imports with a constant** leak because `articles.tauri.ts` creates the store when the module loads, which the bundler must assume matters (inference; the leak itself is measured).
- **Vite modes** (`--mode web`) are a possible switch instead of `PLATFORM`, but `svelte.config.js` does not receive the mode. Modes also select `.env` files, which is a different job.
- **Context from `+layout.svelte`** does not replace any of these: something still has to choose the module at build time. It could be added later if component tests need a fake `platform`.

Two details of the conditions approach:

- Setting `resolve.conditions` replaces Vite's defaults, so they must be listed again. The option [is not inherited](https://vite.dev/config/shared-options.html#resolve-conditions) by the server build, so `ssr.resolve.conditions` is needed too. SvelteKit builds a server bundle even for a static site, and Vitest reads the `ssr` list. Leaving out either line breaks the build.
- The `types` entry makes TypeScript always look at `desktop.ts` ([it always matches `types`](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-exports)). That is safe only while both modules declare `platform: Platform` and export nothing else.

### The Sources page

Use **one page with an optional capability**: `platform.editing` is `null` on the web, and the page shows "Add File" and "Delete" only when it is there. TypeScript rejects use of `editing` without a null check. The list, Progress and the "could not be read" message stay shared.

Two separate page components would duplicate all of that to save a few lines. Giving the web a full `EditableArticleStore` whose methods throw would undo the split made in [ADR-0003](../../docs/adr/0003-progress-separate-from-articles.md).

## 5. The web adapters

**`ArticleFiles`: `import.meta.glob`, lazy, as raw text.**

```ts
const files = import.meta.glob<string>("/articles/*.decl", { query: "?raw", import: "default" });
```

The keys are source paths, so the ref stays `mittelalter.decl` whatever the content. This fits ADR-0003: editing an Article keeps its Progress, renaming the file resets it. [Lazy globs](https://vite.dev/guide/features.html#glob-import) give each Article its own chunk with a content hash in its name.

- The alternative, `static/` plus a manifest, needs a list of files that must be kept in step, and Pages serves files with a 10-minute cache (`max-age=600`, observed). Its advantage is stable addresses.
- Known weakness of the glob: a tab left open across a deployment may ask for a chunk that is gone. The store would count that Article as unreadable until a reload.
- `listArticles` and `randomSentence` read every Article, so all are downloaded on first use. The Papageien Article is 121 kB, or 12 kB gzipped, so this does not matter yet. (Corrected: this said 9 kB, the size of the small sample.)

**`ProgressRecords`: `localStorage`, key `luckentext:progress:<ref>`.**

- Storage belongs to the [origin](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage), and all your project sites share `danrocag.github.io`. Hence the prefix, and never `localStorage.clear()`.
- The limit is [5 MiB per origin](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria#web_storage). Records hold whole Sentences, but this is still thousands of them.
- Access can throw `SecurityError` and writing `QuotaExceededError`. Let both through: the store already treats a failed read as "report it and overwrite nothing". Practice still works without storage, because choosing a Sentence does not read Progress.

**`Notices`: `toast.error` from `svelte-sonner` for errors.** It is installed and `<Toaster>` is already in the layout. `confirm` is never called while `editing` is `null`, so `window.confirm` is enough to satisfy the type.

## 6. What was tested

In a copy of the repo, with the sketch above implemented:

| Test | Result |
|---|---|
| `npm run check` | 0 errors |
| `npm test` | 215 of 215 pass, as before |
| Vitest importing `#platform`, for each `PLATFORM` | Gets the right module. The web store lists the Article and saves Progress under the prefixed key (with a fake `localStorage`). |
| `BASE_PATH=/Luckentext npm run build:web`, then search the output for Tauri | **0 files** mention `tauri` or `plugin:` |
| `npm run build:desktop` | Contains the Tauri code, as it should |
| Web build in headless Chromium, on a small server imitating Pages under `/Luckentext/` | Home, both sidebar links, direct `/sources` and `/sources/` work. "Add File" and "Delete" are absent. Unknown URLs show the app's error page. |
| Same, with the current sidebar | "Exercises" leaves the site |
| `PLATFORM=wbe`, or the web build started by Tauri | Both stop with our message |
| No condition set | `No known conditions for "#platform" specifier` |
| `notices` removed from `web.ts` | `npm run check` fails and names the file |
| `PLATFORM=web vite dev` | Serves the web version |
| `tauri build --debug --no-bundle` | Compiles with `frontendDist: ../build/desktop` |

The first prerendered build **failed** because of the missing favicon; the later ones had an icon added.

**Not tested:**

- A real deployment, or the workflow file.
- The desktop app was compiled but not opened, because it would have used your real Articles and Progress.
- Release bundles, `tauri dev`, and browsers other than Chromium.
- `localStorage` failures in a real browser.

## 7. Decisions for you

1. **Which Articles are published**, and how their sources are credited. The sample is from Wikipedia, whose text licence [requires attribution](https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content). The spec for [separate Progress](../separate-progress/spec.md) already lists this as open.
2. **Where they live and what they are called.** Suggested: `articles/<name>.decl` at the repo root. Names are permanent, since renaming resets Progress.
3. **Is `/Luckentext/` the final address?** A custom domain or repo rename later would change the address, and a new domain would lose learners' Progress.
4. **Will anyone build this on Windows?** `PLATFORM=web vite build` in an npm script does not work in the Windows shell; that would need a small helper such as `cross-env`.

## 8. Order of work

1. Fix the sidebar links and add the favicon. Useful on its own.
2. Add `Platform`, `desktop.ts` and `#platform`, and move both pages to it. No visible change on desktop.
3. Add the web adapters with tests, `web.ts`, and the `build:web` and `dev:web` scripts. Give web dev its own port: `vite.config.js` fixes 1420, so it would clash with `tauri dev`.
4. Split the output directories, update `tauri.conf.json`, turn on prerendering.
5. Commit the chosen Articles with attribution, add the workflow, enable Pages.

An ADR for the `#platform` mechanism would fit with step 2.
