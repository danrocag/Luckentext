# Choose forms from the keyboard

Status: ready-for-agent
Blocked by: 07 (implemented)

## What

The learner can answer a whole Sentence without the mouse: ←/→ move the active Blank, ↑/↓ change its choice, and 1–9 pick a form and move on.

Spec: sections 3 and 4.

## Changes

- Session: `move(step)`, `cycle(step)` and `chooseNth(n)`, with the phase rules and edge behaviour in the spec's command table (no wrapping at the ends of the Sentence; `cycle` wraps within the Candidate list; `chooseNth` on the last Blank stays).
- `src/lib/shortcuts.ts`: the command type becomes a union carrying arguments. Map Enter, Mod+Enter, Mod+R, ←/→, ↑/↓ and 1–9 as in the spec's key table. Letters, Backspace and Escape wait for [Type-ahead](09-type-ahead.md); Space and Mod+E wait for [Show and hide Explanations after grading](10-explanation-controls.md).
- `Sentence.svelte`: runs the mapped command, and shows each form's number (1–9) in the dropdown. Enter submits even while a dropdown is open.

## Acceptance criteria

- A whole Sentence can be answered, submitted, reset and replaced from the keyboard alone.
- ←/→ and ↑/↓ work after grading as the spec says: moving still works, changing the choice does nothing.
- `shortcuts.test.ts` covers these keys on Mac and elsewhere, plus the ignored presses (Alt, composing).
- `practice.test.ts` covers the three commands in both phases and at both ends.
- `npm test` and `npm run check` pass.
