# Deepen the Article store

Status: ready-for-agent
Strength: Strong
Dependency category: local-substitutable

## Problem

`src/lib/db.ts` restates its storage rules in each function, and each caller has to know how the pieces fit together.

- The `"db"` directory and `BaseDirectory.AppData` are repeated across `ensure_db_exists`, `add_to_db`, `get_decl`, `fetch_db`, `writeDecl` and `random_sentence`. `add_to_db` and `writeDecl` are near duplicates. The fix in dfe12f8 was one function missing this path.
- What counts as an Article differs by caller. `fetch_db` skips non-`.decl` files and malformed Articles, while `random_sentence` does neither.
- Import is spread over `src/routes/+page.svelte` (dialog, `open_decl`, `path.basename`, `add_to_db`).
- `add_to_db`'s `title` parameter is really the filename, which is the `ArticleRef`. `ArticleMetadata` carries no ref.

None of this can be tested without Tauri.

## Design

See `docs/adr/0001-storage-agnostic-article-store.md` for why the store is shaped this way.

### Public interface

The store is a factory. Its interface speaks only domain types: no filenames, paths or decl text cross it.

```ts
function createArticleStore(files: ArticleFiles, random?: () => number): ArticleStore;

type ArticleStore = {
  addArticle(article: Article): Promise<ArticleRef>;
  listArticles(): Promise<{ articles: ArticleMetadata[]; unreadable: number }>;
  getSentence(ref: SentenceRef): Promise<Word[]>;
  markCompleted(ref: SentenceRef): Promise<void>;
  randomSentence(): Promise<SentenceRef | null>;
};
```

- `ArticleRef` is an opaque string minted by the store. Callers never build or inspect one.
- `ArticleMetadata` gains a `ref` field.
- `random` defaults to `Math.random` and exists so tests are deterministic.
- The methods are closures, so they can be passed as callbacks without binding.

### Internal filesystem seam

```ts
type ArticleFiles = {
  list(): Promise<string[]>; // names in the store directory
  read(name: string): Promise<string>;
  write(name: string, text: string): Promise<void>;
};
```

- **Tauri adapter**: the only code that knows `"db"`, `BaseDirectory.AppData`, `mkdir` and `path.join`. It awaits directory creation before every operation and remembers that promise, so `mkdir` runs once per app session.
- **In-memory adapter**: a `Map<string, string>`, exported so issue 02's tests can reuse it.

### Initialisation

There is no setup step. The default instance is created at module load, which does no I/O and cannot fail. The directory is created lazily by the Tauri adapter on first use, so a failure to create it surfaces from the first store call.

### Import

- `addArticle(article)` is the core operation and takes an already-parsed `Article`.
- `importDeclFile(path)` lives outside the store. It takes its own `readText(path)` dependency, parses with `parseDecl`, and calls `addArticle`. It does not add a method to `ArticleFiles`.
- The file dialog and its cancel handling stay in `src/routes/+page.svelte`.

## Rules

- **Minting refs**: a slug of the Article's title plus `.decl`. If that name is taken by an Article with a different origin, add a numeric suffix. Files already on disk keep their names as refs.
- **Duplicates**: two Articles are the same when `title` and `origin` both match. `addArticle` refuses the second and overwrites nothing.
- **Validity**: an Article with no Sentences is invalid. Enforce this in `addArticle` and in the decl parser. Zero-ending Holes (`full` equal to `prefix`, such as `ein`) stay valid; both saved Articles contain them.
- **Stray files**: names not ending in `.decl` are ignored silently everywhere.
- **Unreadable Articles**: a `.decl` file that fails to parse or is invalid is never listed and never picked for practice. `listArticles` reports how many there are as `unreadable`, a count only.
- **Empty store**: `randomSentence` returns `null` when there is no readable Article.
- **Random selection**: unchanged from today. Pick a random readable Article, then a random Sentence in it, completed ones included.
- **Completion ratio**: completed Sentences divided by total Sentences, computed in the store.
- **Stale refs**: `getSentence` and `markCompleted` throw when the Article is unknown or the index is out of range.
- **Errors**: the store throws one class, `ArticleStoreError extends Error`, with a `kind` of `"duplicate"`, `"invalid"` or `"stale-ref"` and a `message` a learner can read. `importDeclFile` throws the `"invalid"` kind when the file does not parse.

## Code layout

- `src/lib/articles.ts`: `Article`, `ArticleEntry`, `ArticleRef`, `SentenceRef`, `ArticleMetadata`, `ArticleStoreError`, `ArticleFiles`, `createArticleStore`, and the in-memory adapter. It must not import `@tauri-apps/*`.
- `src/lib/articles.tauri.ts`: the Tauri adapter, `importDeclFile` wired to Tauri's `readTextFile`, and the default `articles` instance that the routes import.
- `src/lib/decl.ts`: the file format only, meaning `parseDecl` and its guards, returning an `Article`.
- `src/lib/articles.test.ts`: the tests below.
- Delete `src/lib/db.ts`. Do not leave compatibility re-exports.

Names follow `GLOSSARY.md`: `Decl` becomes `Article` and `DeclEntry` becomes `ArticleEntry`. "decl" remains only as the name of the file format (`parseDecl`, the `.decl` extension). The JSON shape on disk does not change.

## Route changes

Change the routes only as far as the new interface forces. Issue 02 rewrites the practice flow.

- `src/routes/+page.svelte`: await the import, show the error's `message` on failure, refresh the list after a successful import, and show the unreadable count when it is above zero.
- `src/routes/sentence/+page.svelte`: show an "import an Article first" message when `randomSentence()` returns `null`.
- `src/lib/components/Sentence.svelte`: do not change.

## Known bugs in this area

All five are fixed by this issue.

- `ensure_db_exists()` is not awaited in `add_to_db`, `fetch_db` or `random_sentence`, so first run can race with the read or write. Fixed by the Tauri adapter awaiting directory creation.
- `random_sentence` throws on an empty db (`entries[0]` is undefined) and on any stray or malformed file. Fixed by the `null` return and the unreadable rule.
- An Article with empty `content` makes `get_sentence` throw, and gives a `NaN` completion ratio. Fixed by the validity rule.
- `add_to_db` is not awaited in `+page.svelte`, so write failures go unreported. Fixed in the route change.
- Importing a file with an existing name silently overwrites it and loses its completion progress. Fixed by refusing duplicates and minting unique refs.

## Deferred

- **Concurrent completion writes**: two overlapping `markCompleted` calls on one Article can lose an update, because each rewrites the whole file. The current UI cannot trigger this.
- **Progress stored separately from content**: completion stays inside the Article file. Revisit when progress becomes richer than one boolean per Sentence.
- **SQLite**: no database work here. See the ADR.

## Acceptance criteria

- Storage rules and the definition of an Article live in one module.
- `src/lib/db.ts` is gone and both routes use the default `articles` instance.
- Tests run through the store's public interface with the in-memory adapter, under plain Vitest, and cover:
  - first run on an empty store
  - `randomSentence` returns `null` on an empty store
  - stray files are ignored
  - malformed files are counted as unreadable and never picked
  - add followed by list and read
  - a duplicate is refused and the existing Article's progress is intact
  - an Article with no Sentences is refused
  - zero-ending Holes are accepted
  - the completion ratio after `markCompleted`
  - a stale ref throws with kind `"stale-ref"`
  - random selection is deterministic with an injected `random`
- The existing tests in `src/lib/decl.test.ts` and `src/lib/words.test.ts` still pass.

## Comments

- 2026-11-10: Grilled with Daniel. The three open questions are resolved above: a duplicate import is refused, unreadable Articles are reported as a count, and the interface is the one under Design.
- 2026-11-10: Implemented, not yet committed. `npm test` and `npm run check` pass; the Tauri adapter and the two routes have not been exercised in the running app. Three things go beyond the text above: the importer is built by `createDeclImporter(store, readText)` in `src/lib/articles.ts` so it can be tested without Tauri, `decl.ts` exports its `isArticle` guard so `addArticle` validates with the same rule as the parser, and the now-unused `randint` was removed from `src/lib/utils.ts`.
