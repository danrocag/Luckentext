# Type-ahead

Status: ready-for-agent
Blocked by: 08 (implemented)

## What

Typing letters on the active Blank fills in the first Candidate form that starts or ends with them, so typing just the ending ("m", "en") is enough.

Spec: section 3 (State: `typed`; Commands: `type`, `erase`, `clearTyped`; the Type-ahead subsection), section 4 (letters, Backspace, Escape) and section 5 (filtered dropdown).

## Changes

- Pieces of a Sentence module: `typeAheadMatches(blank, typed)`.
- Session: `typed`, `type(letter)`, `erase()` and `clearTyped()`. Every other command that the spec says clears `typed` must do so.
- `src/lib/shortcuts.ts`: a single letter (umlauts and ß included, plain or with Shift) maps to `type`, Backspace to `erase`, Escape to `clearTyped`.
- `Sentence.svelte`: while `typed` is non-empty, the dropdown lists only the matches, keeps each form's full-list number, and shows `typed` at its top.

## Acceptance criteria

- Ignored letters, case-insensitive matching, matching at either end, file-order choice, `erase` down to empty keeping the choice, and no moving on after a unique match are all tested in `practice.test.ts` or `blanks.test.ts`.
- Each command listed in the spec as clearing `typed` is tested to do so.
- `shortcuts.test.ts` covers letters, Shift+letter, umlauts, ß, Backspace and Escape.
- `npm test` and `npm run check` pass.
