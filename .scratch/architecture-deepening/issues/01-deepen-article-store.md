# Deepen the Article store

Status: needs-triage
Strength: Strong
Dependency category: local-substitutable

## Problem

`src/lib/db.ts` restates its storage rules in each function, and each caller has to know how the pieces fit together.

- The `"db"` directory and `BaseDirectory.AppData` are repeated across `ensure_db_exists`, `add_to_db`, `get_decl`, `fetch_db`, `writeDecl` and `random_sentence`. `add_to_db` and `writeDecl` are near duplicates. The fix in dfe12f8 was one function missing this path.
- What counts as an Article differs by caller. `fetch_db` skips non-`.decl` files and malformed Articles, while `random_sentence` does neither.
- Import is spread over `src/routes/+page.svelte` (dialog, `open_decl`, `path.basename`, `add_to_db`).
- `add_to_db`'s `title` parameter is really the filename, which is the `ArticleRef`. `ArticleMetadata` carries no ref.

None of this can be tested without Tauri.

## What should move behind the seam

Storage layout, directory setup and its ordering, what counts as an Article, the completion read-modify-write, the completion ratio, and import. The filesystem sits behind an internal seam with two adapters: Tauri fs and an in-memory fake.

## Known bugs in this area

- `ensure_db_exists()` is not awaited in `add_to_db`, `fetch_db` or `random_sentence`, so first run can race with the read or write.
- `random_sentence` throws on an empty db (`entries[0]` is undefined) and on any stray or malformed file.
- An Article with empty `content` makes `get_sentence` throw, and gives a `NaN` completion ratio.
- `add_to_db` is not awaited in `+page.svelte`, so write failures go unreported.
- Importing a file with an existing name silently overwrites it and loses its completion progress.

## Acceptance criteria

- Storage rules and the definition of an Article live in one module.
- Tests run through that module's interface with the in-memory adapter and cover first run, empty db, stray files, malformed files, and import followed by read.
- The bugs above are fixed or explicitly deferred.
- Zero-ending Holes (`full` equal to `prefix`, such as `ein`) stay valid. Both saved Articles contain them.

## Open questions

- What should importing a file with an existing name do?
- Should an unreadable Article be hidden or reported to the learner?
- The interface still needs a design pass.
