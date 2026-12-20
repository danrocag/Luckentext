# New format, store and choosing a form by mouse

Status: ready-for-agent
Blocked by: 06 (implemented)

## What

This is the tracer bullet. The app reads Declension Analyzer Articles, and the learner chooses each Blank's form with the mouse, submits, and sees the grades and the Explanations of wrong Blanks. The prefix model goes entirely. Keyboard choosing, type-ahead and the Explanation controls come in later slices.

Spec: sections 1 and 2 in full. From sections 3 and 5, only the parts listed below. From section 6, the `words.ts` items.

## Changes

**Format** (spec section 1)
- Replace `src/lib/words.ts` and `words.test.ts` with a module for the pieces of a Sentence (suggested `src/lib/blanks.ts`): `Blank`, `Verdict`, `Sentence`, `isBlank`, `gradeOf`. `typeAheadMatches` waits for [Type-ahead](09-type-ahead.md).
- `src/lib/decl.ts`: the new `ArticleSchema` with all 12 validation rules, reasons in the "Sentence 2, Blank 3: …" style, the old-format message, and unknown fields kept.

**Store** (spec section 2)
- `src/lib/articles.ts`: `sentences` instead of `content`; `getSentence` returns a `Sentence`; `markCompleted` maintains the `completed` index list; `listArticles` computes the fraction from it.
- `src/routes/+page.svelte`: the import dialog accepts `json` and `decl`.
- `docs/adr/0001-storage-agnostic-article-store.md`: the dated note on the stored file.

**Session** (spec section 3, this subset)
- State: `answers` (per Blank, form or `null`), `grades`, `allCorrect`, `active` and `openExplanations`, with Blanks indexed among the Blanks.
- Commands: `activate(b)`, `choose(form)`, `submit()`, `reset()`, `newSentence()`, `start()`, with the phase rules, the active Blank and the open Explanations exactly as the spec's table says. `submit` is allowed with Blanks unanswered, and it opens the Explanations of the wrong Blanks.

**View** (spec section 5, this subset; built from shadcn-svelte components)
- Running text and Blank slots.
- The active Blank, with its dropdown always open; clicking a Blank activates it, and clicking a form chooses it.
- After grading: the standard, marked and wrong presentation, and the inline Explanations of wrong Blanks.
- The command row: Submit, Reset, New sentence.

## Acceptance criteria

- Importing the sample `.scratch/choice-exercises/sample-mittelalter.json` works, and its Sentences can be practised by mouse.
- Importing an old prefix-format file is refused with the regenerate message, and stored old files count as unreadable.
- Completing a Sentence (no Blank wrong) adds its index to `completed` in the stored file, once, and the home page shows the fraction.
- A *marked* choice is graded right and shows its note; a wrong or empty Blank shows the Observed form and opens its Explanation.
- The tests from spec section 7 for the format, `gradeOf`, the store, and the session commands in this slice exist and pass.
- No `Hole`, `prefix`, `full` or `isCorrectAnswer` remains in `src/`.
- `npm test` and `npm run check` pass.
