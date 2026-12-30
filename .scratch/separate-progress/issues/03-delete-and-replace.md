# Delete and replace Articles

Status: closed
Blocked by: 01 (implemented), 02 (implemented)

## What

In Sources, the learner can delete an Article, and importing one that already exists offers to replace it.

Spec: section 6, and `replaceArticle` and `deleteArticle` from section 1.

## Changes

- `src/lib/articles.ts`: `remove` on the editable files seam, `replaceArticle`, `deleteArticle`, and `confirmReplace` in `createDeclImporter`.
- `src/lib/articles.tauri.ts`: `remove`, and the importer wired to `Notices.confirm`.
- `src/routes/sources/+page.svelte`: the delete button and its confirmation.

`fs:allow-appdata-write-recursive`, already granted, includes the remove command.

## Acceptance criteria

- Deleting removes both the Article and its Progress; importing it again starts at 0 %.
- If removing the Progress fails, the Article is still there.
- Replacing keeps the ref and the Progress of unchanged Sentences. Declining changes nothing and shows no error.
- Store and importer tests cover these, plus `stale-ref` for both new methods and `invalid` for `replaceArticle`.
- Deleting and replacing are tried in the desktop app.
- `npm test` and `npm run check` pass.
