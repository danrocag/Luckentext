# Replace the hand-written decl guards with zod schemas

Status: ready-for-agent
Strength: Worth exploring
Dependency category: in-process
Blocked by: 03 (implemented)

## Problem

Issue 03 adds zod for the explanation response and the settings file. The older guards are still written by hand, so the codebase validates untrusted JSON in two styles.

- `isHole` and `isWord` in `src/lib/words.ts`.
- `isArticleEntry` and `isArticle` in `src/lib/decl.ts`, used by `parseDecl` and by `addArticle` in `src/lib/articles.ts`.

The guards answer only yes or no. An invalid Article on import cannot say which Sentence or field is wrong. That criterion comes from issue 04, which is closed.

## Design

### Schemas

- Define `Hole`, `Word`, `ArticleEntry` and `Article` as zod schemas, and derive the types from them.
- Keep the rule that a Hole's `full` starts with its `prefix`, as a refinement with its own message.
- Keep the rule that an Article with no Sentences is invalid.

### Guards

- `isHole`, `isWord` and `isArticle` stay exported, each a one-liner over `Schema.safeParse(x).success`. `words.test.ts` keeps importing them.
- `isArticleEntry` is removed. It was not exported.
- Callers that need to know what failed use the schemas directly.

### `parseDecl`

- `parseDecl(s)` returns `{ ok: true, article } | { ok: false, reason: string }` in place of `Article | null`.
- Invalid JSON is `{ ok: false }` with a reason saying the file is not valid JSON.

### The reason

The reason is written for the learner, not taken from `z.prettifyError`.

- Paths a decl file can have are named with 1-based indices: "Sentence 3, word 5: the full word must start with its prefix", "Sentence 2: …", "title: …", "origin: …".
- An empty `content` reads as "the article has no sentences".
- Any other path falls back to zod's message.
- Only the first issue is reported.

### Callers

- `createDeclImporter` puts the reason into its `"invalid"` `ArticleStoreError` message.
- `addArticle` validates with the `Article` schema and puts the same kind of reason into its `"invalid"` message.
- `readArticle` in the store still turns any failure into an unreadable count, as it does today.

## Acceptance criteria

- No hand-written type guard remains for `Hole`, `Word`, `ArticleEntry` or `Article`.
- Importing an invalid Article shows a message saying which Sentence or field is wrong.
- `words.test.ts` and `articles.test.ts` pass with their expectations unchanged. `decl.test.ts` changes only where it asserted `null`.
- New tests in `decl.test.ts` cover the reason for a bad prefix, an empty `content`, a missing `title`, and invalid JSON.
- `npm test` and `npm run check` pass.

## Comments

- 2026-11-12: Split out of issue 03 while grilling it with Daniel. Issue 03 limits zod to the explanation response and the settings file.
- 2026-11-12: Grilled with Daniel. Both open questions are resolved above: the guards stay as wrappers over the schemas, and `parseDecl` returns a reason, which the store's `"invalid"` errors carry. This absorbs issue 04's remaining criterion.
