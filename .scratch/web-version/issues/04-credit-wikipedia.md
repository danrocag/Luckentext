# Credit Wikipedia

Status: closed
Blocked by: 03 (implemented)

## What

On the web, the Exercises page credits the Wikipedia article that the Sentence comes from, as CC BY-SA 4.0 requires.

Spec: section 5, and `Credit` and `creditFor` from section 1.

## Changes

- `src/lib/platform/platform.ts`: `Credit` and `creditFor`. `desktop.ts` always gives null.
- `src/lib/platform/credits.ts`, used by `web.ts`.
- `src/lib/components/ArticleCredit.svelte`, shown by `src/routes/+page.svelte` below the Sentence. `Sentence.svelte` does not change.

## Acceptance criteria

- The credit has the wording of the spec and working links to the article, its history and the licence. It is there while answering and after grading.
- The desktop app shows no credit.
- A test fails when a file in `gh_pages_static/articles/` has no credit, or a credit has no file.
- `npm test` and `npm run check` pass.
