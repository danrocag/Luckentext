# The Practice session's interface for choosing

Type: grilling
Status: resolved
Blocked by: 04

## Question

What state and commands does the Practice session (`src/lib/practice.svelte.ts`) expose once answers are choices among Candidate forms and Explanations come with the Article?

To decide:

- What an answer is: the chosen Candidate form, its index, or nothing yet.
- What a grade per Blank carries: right, marked or wrong.
- Whether the active Blank from [Prototype choosing a Candidate form by dropdown and keyboard](04-prototype-choice-ui.md) is session state, so it can be tested without a DOM, or only component state.
- Which Explanations are open after grading, and the command that opens one.
- What goes: the `explainer` dependency, `canExplain`, the `loading` Explanation state and the Explanation error path.
- What happens to `submit` when some Blanks have no choice yet: allowed and graded wrong, or refused.

Follow the codebase-design vocabulary. The session keeps owning the whole flow, so Sentence.svelte stays a renderer.

## Comments

- 2026-12-20: The prototype chose variant B with type-ahead (see [its answer](04-prototype-choice-ui.md#answer)). This adds a question here: typing on the active Blank keeps a buffer of typed letters that fills in the first matching Candidate form. Is that buffer session state? Does a unique match move on to the next Blank? What clears it (Backspace, moving away, a digit or ↑/↓)? The active Blank, the open Explanations and "All explanations" are settled UI behaviour; this ticket decides where they live.

## Answer

Settled in a grilling session (2026-12-20).

**State lives in the session.** The active Blank, the typed letters and the open Explanations are session state, so the whole keyboard flow is tested under plain Vitest with no DOM. `Sentence.svelte` only renders and calls commands.

**Keys map to semantic commands.** `shortcuts.ts` stays a pure function from a key press to a command. Mouse clicks call the same commands. The session never sees a `KeyboardEvent`.

**Dependencies:** `store` and `report` only. `report` is for store failures.

**State**
- `answers`: per Blank, the chosen Candidate form as text, or `null`.
- `grades` (only while graded): per Blank, `"standard" | "marked" | "wrong"`. An unanswered Blank is `"wrong"`.
- `allCorrect`: no Blank is wrong. That is what marks the Sentence completed.
- the active Blank;
- the typed letters;
- which Blanks' Explanations are open.

**Commands, by phase**

| Command | Answering | Graded | Effect |
|---|---|---|---|
| `activate(b)` | ✓ | ✓ | Makes Blank `b` active (a click). |
| `move(±1)` | ✓ | ✓ | ←/→. Stays put at either end, with no wrapping. |
| `choose(form)` | ✓ | | Chooses a form for the active Blank (a click in its dropdown). |
| `chooseNth(n)` | ✓ | | 1–9: chooses the n-th Candidate and moves on. On the last Blank it chooses and stays. |
| `cycle(±1)` | ✓ | | ↑/↓: changes the active Blank's choice directly. |
| `type(letter)` / `erase()` | ✓ | | Type-ahead, below. |
| `submit()` | ✓ | | Allowed with Blanks unanswered, which are graded wrong. Opens every wrong Blank's Explanation and activates the first wrong Blank (or leaves the active one if none is wrong). |
| `toggleExplanation()` | | ✓ | Space or a click: opens or closes the active Blank's Explanation. |
| `showAllExplanations()` | | ✓ | ⌘/Ctrl+E. |
| `reset()` | ✓ | ✓ | Clears answers and typed letters, closes Explanations, activates the first Blank. |
| `newSentence()` | any | any | As today. The new Sentence starts with the first Blank active. |

Outside the phases listed, a command does nothing, as today.

**Type-ahead**
- Each letter is added to the typed letters. The choice becomes the first Candidate form, in file order, that starts or ends with them, ignoring case.
- A letter that would leave no match is ignored.
- A unique match does not move on to the next Blank.
- `erase()` (Backspace) removes the last letter and matches again. If that empties the typed letters, the choice stays as it is.
- The typed letters are cleared by `move`, `activate`, `cycle`, `chooseNth`, Escape, `submit` and `reset`. There is no timeout.
- While letters are typed, the dropdown shows only the matches, with the typed letters at its top.

**What goes:** the `explainer` dependency, `canExplain`, `ExplanationState` with its `loading` status, `explain()`, and the toast that pointed to Settings. `reset` no longer keeps Explanations: they exist only after grading. `Hole` becomes `Blank` in code.

**A new validation rule** for [Format and scope of the move to analyzer Articles](01-format-and-scope.md): a Blank's Candidate forms must be distinct.

**Glossary:** "active Blank" is interaction, not domain, and stays out of `GLOSSARY.md`.
