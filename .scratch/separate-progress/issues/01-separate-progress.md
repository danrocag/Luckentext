# Separate Progress from Articles

Status: ready-for-agent

## What

Completing a Sentence writes a Progress record instead of the Article file, and records the Sentence by its original text. The learner sees no difference, and existing Progress is carried over.

Spec: sections 2, 3 and 4 in full. From section 1, everything except `replaceArticle` and `deleteArticle`.

## Changes

- `src/lib/blanks.ts`: a function for a Sentence's original text.
- `src/lib/decl.ts`: `completed` and its checks go.
- `src/lib/articles.ts`: the `ArticleStore` / `EditableArticleStore` and `ArticleFiles` / `EditableArticleFiles` splits, the `ProgressRecords` seam and its in-memory adapter. `addArticle` clears leftover Progress under a new ref.
- `src/lib/articles.tauri.ts`: the files adapter becomes an `EditableArticleFiles` (`remove` comes in issue 03), with no read-only one beside it. The Progress adapter over `progress/` in AppData. A missing record gives null; any other failure rejects.
- `.scratch/separate-progress/migrate-progress.mjs`: the one-off script.

`src/lib/practice.svelte.ts` does not change.

## Acceptance criteria

- `markCompleted` leaves the Article file untouched and records each text once.
- Tests cover: the fraction when Sentences moved, changed or disappeared; two Sentences with the same text; a damaged record, and a record of another version, counting as empty; a failed read rejecting without a write; leftover Progress not passing to a new Article.
- An Article file with a `completed` field is accepted and shows no Progress from it.
- The script is tried on a copy of the real data first, then run once on the real data with the app closed. Sources then shows the same percentages as before.
- `npm test` and `npm run check` pass.
