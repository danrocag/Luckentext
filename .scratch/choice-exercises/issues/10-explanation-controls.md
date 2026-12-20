# Show and hide Explanations after grading

Status: ready-for-agent
Blocked by: 08 (implemented)

## What

After grading, the learner can open any Blank's Explanation, not just the wrong ones, and open them all at once.

Spec: section 3 (`toggleExplanation`, `showAllExplanations`), section 4 (Space, Mod+E) and section 5 (Blank click after grading, "All explanations" in the command row, empty `explanation`).

## Changes

- Session: `toggleExplanation()` and `showAllExplanations()`, which work only while graded.
- `src/lib/shortcuts.ts`: Space maps to `toggleExplanation`, Mod+E to `showAllExplanations`.
- `Sentence.svelte`: after grading, clicking a Blank activates it and toggles its Explanation. The command row gains "All explanations" (Mod E), shown as unavailable while answering. An empty `explanation` shows "Keine Erklärung." (wording free).

## Acceptance criteria

- After grading, Space and a click open or close the active Blank's Explanation, and Mod+E opens them all. While answering, all three do nothing.
- `reset` and `newSentence` close every Explanation (already tested since [New format, store and choosing a form by mouse](07-new-format-and-choosing.md); keep those tests passing).
- `practice.test.ts` and `shortcuts.test.ts` cover the new commands and keys.
- `npm test` and `npm run check` pass.

## Note

This touches the same files as [Type-ahead](09-type-ahead.md). Both are unblocked by [Choose forms from the keyboard](08-keyboard-choosing.md), but run them one after the other to avoid conflicts.
