# Extract the practice session from Sentence.svelte

Status: needs-triage
Strength: Strong
Dependency category: in-process
Blocked by: 01

## Problem

The practice flow lives in the script block of `src/lib/components/Sentence.svelte`, where nothing can call it without a DOM.

- Answers are scraped from the DOM with `querySelectorAll("input")` and `data-index`.
- Identity is split. `src/routes/sentence/+page.svelte` owns `ref`, while `Sentence.svelte` assigns to its non-bindable `words` prop, so the page's `words` stays `[]`.
- The page's `sentence_state` is unused, and `State` is declared twice in `Sentence.svelte`.
- e1b44eb removed side effects from inside a `$derived` and fixed a shadowed `ref` that marked the wrong Sentence. Nothing guards against either returning.

Answer checking itself already lives in `src/lib/words.ts`.

## What should move behind the seam

Phases (loading, hidden, shown), answers, grading of a whole Sentence, the ref and words pair, the completion trigger, stale response handling and the explanation lifecycle. The Article store and the explanation module are passed in as dependencies. `Sentence.svelte` keeps rendering only.

## Known bugs in this area

- A second Submit re-reads inputs that no longer carry `data-index`, so `submitted` has only a `NaN` key. Every Hole then grades as a blank answer: normal Holes turn red and zero-ending Holes turn green.
- Overlapping "New sentence" calls can leave `ref` and `words` mismatched, so `mark_completed` marks the wrong Sentence.
- An explanation still in flight after Reset or New sentence lands on the next Sentence.
- `mark_completed(ref).then()` swallows rejections.
- The form's `onsubmit` has no `preventDefault`, so pressing Enter may navigate. This has not been confirmed at runtime.

## Acceptance criteria

- Grading, resubmit, reset, new sentence and out-of-order responses are tested with no DOM.
- Grading tells "no answer submitted" apart from a blank answer, because a blank answer is correct for a zero-ending Hole.
- `ref` and `words` have one owner.
- `Sentence.svelte` contains no grading or flow logic.
- The bugs above are fixed.

## Open questions

- What should a second Submit do: nothing, or grade again?
- The interface still needs a design pass.
