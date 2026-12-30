# Spec: a web version on GitHub Pages

Status: split into issues (see the end)

## Summary

The app is also published as a static site at `https://danrocag.github.io/Luckentext/`, built from the same code as the desktop app. The web version has a fixed set of Articles, at first only Papageien. The learner can practise and keeps Progress in the browser, but cannot import or delete Articles. Under each Sentence the web version credits Wikipedia.

The desktop app does not change for the learner.

Terms follow [GLOSSARY.md](../../GLOSSARY.md). The reasons for the build setup, the rejected options and the sources are in [research.md](research.md); where the two differ, this spec counts.

## 1. Choosing the platform

The environment variable `PLATFORM` is `desktop` or `web`, and `desktop` when unset. `platform.config.js` at the repo root reads it and exports `target`. It throws when the value is anything else, and when it is `web` while `TAURI_ENV_PLATFORM` is set, since the Tauri CLI must never build the web version.

Pages import one object, `platform`, from `#platform`:

```jsonc
// package.json
"imports": {
  "#platform": {
    "types": "./src/lib/platform/desktop.ts",
    "luckentext-desktop": "./src/lib/platform/desktop.ts",
    "luckentext-web": "./src/lib/platform/web.ts"
  }
}
```

There is no `default`, so a build without a target fails. `vite.config.js` adds the condition `luckentext-${target}` to both `resolve.conditions` and `ssr.resolve.conditions`, each time after Vite's own defaults (`defaultClientConditions`, `defaultServerConditions`), which would otherwise be lost.

```ts
// src/lib/platform/platform.ts
type Platform = {
    articles: ArticleStore;
    notices: Notices;
    /** Null where the Articles are fixed. */
    editing: Editing | null;
    /** The credit to show with an Article, or null when there is none. */
    creditFor(ref: ArticleRef): Credit | null;
};

/** What the learner can do to the collection of Articles, where that is possible. */
type Editing = {
    /** Asks for a decl file and imports it. Does nothing when the learner cancels. */
    importArticle(): Promise<void>;
    deleteArticle(ref: ArticleRef): Promise<void>;
};

type Credit = { title: string; url: string; authorsUrl: string };
```

TypeScript always reads `desktop.ts` for `#platform`. That is safe only while both modules export exactly `platform: Platform` and nothing else.

No file in `src/routes/` or `src/lib/components/` imports a `*.tauri` or `*.web` module.

## 2. Commands

| Command | Result |
|---|---|
| `npm run dev`, `npm run build` | desktop, as today; output in `build/desktop` |
| `npm run dev:web` | web version on port 5173, so it can run beside `tauri dev` on 1420 |
| `npm run build:web` | web version in `build/web` |

`PLATFORM=web vite build` does not work in the Windows shell, so the web commands go through a helper, `scripts/vite-web.js`:

```js
import process from "node:process";

process.env.PLATFORM = "web";
await import("../node_modules/vite/bin/vite.js");
```

`cross-env` would do the same, but its repository is archived, and two lines do not need a dependency.

## 3. The web adapters

**Articles** are files in `gh_pages_static/articles/`, committed to the repo and bundled as raw text with an eager `import.meta.glob`. An Article's ref is its file name, `papageien.decl`. As [ADR-0003](../../docs/adr/0003-progress-separate-from-articles.md) says, changing a file keeps the Progress of unchanged Sentences, and renaming it resets its Progress. So file names are permanent.

Eager, because choosing a Sentence reads every Article anyway. Loading them separately would only add a way to fail: a tab left open during a deployment would ask for a file that is gone. This should be revisited when there are many Articles; Papageien is 121 kB, 12 kB gzipped.

**Progress** is in `localStorage`, one entry per Article, under `luckentext:progress:<ref>`. The prefix is needed because all project sites of one GitHub account share their storage. The adapter never calls `clear()` and lets exceptions through, which the store already handles.

**Notices**: errors are `toast.error` from `svelte-sonner`, whose `<Toaster>` is already in the layout. `confirm` is `window.confirm`; nothing on the web calls it yet.

## 4. Pages

- **Sources** stays one page. "Add File" and "Delete" are there only when `platform.editing` is not null. The list, with Progress, is the same on both.
- **Exercises** shows the credit of section 5 below the Sentence and its buttons when `creditFor` gives one.
- The sidebar links use `resolve` from `$app/paths`. Today "Exercises" links to `/`, which on GitHub Pages leaves the site.

## 5. Crediting Wikipedia

German Wikipedia's text is under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en). Section 3 of the licence asks for credit to the authors, a link to the source, a link to the licence and a statement that the text was changed. An adaptation must be under the same licence. Wikimedia's [terms of use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) (section 7) accept a link to the page as credit to its authors.

The Exercises page shows, whenever a Sentence with a credit is on screen:

> Adapted from the article ["Papageien"](https://de.wikipedia.org/wiki/Papageien) by [its authors](https://de.wikipedia.org/w/index.php?title=Papageien&action=history) on German Wikipedia. Sentences were selected, some of their words were made into Blanks, and Candidate forms and Explanations were added. The original and this adaptation are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

- The credits are in `src/lib/platform/credits.ts`, keyed by ref, so that a second Article cannot appear under the first one's credit. A test fails when a published Article has no credit.
- The desktop's `creditFor` always gives null.
- The published Article file, with its Explanations, is itself under CC BY-SA 4.0, not the MIT licence of the code. The README says so. This also covers the Mittelalter samples already in this public repo (`src/lib/sample-mittelalter.json` and `.scratch/choice-exercises/sample-mittelalter.json`), which have no notice today.

## 6. The static site

- `svelte.config.js`: the web build uses `adapter({ pages: "build/web", fallback: "404.html" })` and `paths.base` from the environment variable `BASE_PATH`, empty when unset. The desktop build uses `adapter({ pages: "build/desktop", fallback: "index.html" })` and no base path. `frontendDist` in `tauri.conf.json` becomes `../build/desktop`.
- `+layout.ts` gains `prerender = true` and keeps `ssr = false`. `/` and `/sources` become real files, and `404.html` handles every other address. The desktop build then warns that its fallback overwrites `index.html`, which is intended.
- Prerendering fails on the favicon that `app.html` links to and that does not exist, so `static/favicon.png` has to be added.

## 7. Publishing

A GitHub Actions workflow runs on every push to `main`, and by hand. It checks, tests, builds with the base path that `actions/configure-pages` reports, and deploys to GitHub Pages. No build output is committed. The workflow is sketched in [research.md, section 3](research.md#workflow).

## Tried out

Sections 1 to 6 were built in a throwaway copy of the repo with the real Papageien Article:

- The web build has no Tauri code. `npm run check` and all 215 tests pass, and the desktop frontend builds.
- In headless Chromium, under `/Luckentext/` and with `dev:web`, both pages, the sidebar links and the credit work.

Not tried: the workflow, a real deployment, the helper on Windows, and other browsers.

## Out of scope

- Importing Articles on the web, and moving Progress between browsers or from the desktop.
- Credits in the desktop app.
- A layout for phones.
- Changing the shortcuts. On the web, Mod+R on the Exercises page resets the Sentence instead of reloading the page.

## Issues

1. [Links and favicon](issues/01-links-and-favicon.md)
2. [Choose the platform at build time](issues/02-platform-module.md)
3. [The web version, run locally](issues/03-web-version.md)
4. [Credit Wikipedia](issues/04-credit-wikipedia.md)
5. [Build the static site](issues/05-static-site.md)
6. [Deployment workflow](issues/06-workflow.md)
7. [Go live](issues/07-go-live.md)
