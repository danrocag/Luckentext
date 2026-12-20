# Prototype choosing a Candidate form by dropdown and keyboard

Type: prototype
Status: resolved
Blocked by:

## Question

How does a learner choose a Candidate form for each Blank, and see Explanations after grading, so that it works equally well by mouse and by keyboard?

Starting point from the learner: each Blank is a **dropdown**, and keyboard use has **one dropdown active at a time**. Things to settle by reacting to rough versions:

- How the active Blank is shown, and how it moves: Tab and Shift+Tab, arrows, or moving on automatically after a choice.
- How a Candidate is picked from the keyboard: number keys 1–6, arrows plus Enter, or typing the first letters.
- How Enter (submit) and the ⌘/Ctrl shortcuts (reset, new sentence) coexist with an open dropdown.
- How the text between Blanks renders, now that it comes as runs with spaces and punctuation (`" Geschichte "`) rather than single words.
- After grading: how right, *marked* (with its note) and wrong Blanks look, where a wrong Blank's Observed form shows, where its Explanation appears (beside the Blank, in a list below, in a popover), and how the learner opens another Blank's Explanation. Also what becomes of the Explain button and ⌘E.

Use [the sample Article](../sample-mittelalter.json) for real data. The grading and Explanation rules are fixed in [Grading a choice and when Explanations show](03-grading-and-explanations.md).

## Comments

- 2026-12-20: Prototype built, awaiting the learner's reaction. Three variants on `/sentence?variant=A|B|C` in dev builds (`?variant=old` is the current page): `src/routes/sentence/prototype-choice/` plus `src/lib/components/PrototypeSwitcher.svelte`. They use the sample Article plus one synthetic Sentence with a *marked* form, all in memory. Once a winner is chosen, the variants move to a throwaway `prototype/choice-ui` branch and leave main.
- 2026-12-20: The prototype's elements (dropdown list, Blank slot, Explanation box, switcher) are hand-rolled. That was fine for a throwaway, but the real build must use shadcn-svelte components so it matches the rest of the app. Add the missing ones with the shadcn-svelte CLI (likely Popover with Command for the filterable list) instead of writing custom elements.

## Answer

Variant **B (Prose + inline Explanations)**, plus typing to fill the active Blank as in variant C. The three variants are kept on the local throwaway branch `prototype/choice-ui` (commit f131644, never merged); open `/sentence?variant=B` there to see the chosen one.

- **Text** reads as running prose, not chips. A Blank is a slot in the line as wide as its longest Candidate form.
- **One Blank is active.** Its dropdown is always open beneath it; no other Blank shows a list. Clicking a Blank makes it active.
- **Keys while answering:**
  - ←/→ move to the previous or next Blank;
  - ↑/↓ change the active Blank's choice directly, as a native select does;
  - 1–9 pick a Candidate form by its position and move on to the next Blank;
  - **typing** letters filters the active Blank's Candidates, matching the start or the end of a form ("m" → dem, europäischem), and fills in the first match.
- **Enter always submits.** Choosing never needs Enter. ⌘/Ctrl+R resets and ⌘/Ctrl+↵ loads a new sentence, as today.
- **After grading:** right Blanks are green; *marked* ones are amber with a "markiert" note; wrong ones are red, showing the chosen form struck through and then the Observed form. Under each wrong Blank the text breaks open to show its Explanation as numbered steps. ←/→ plus Space, or a click, opens any other Blank's Explanation in the same place.
- **The Explain button** becomes "All explanations" (⌘/Ctrl+E). It works only after grading and opens every Explanation.
- **Built from shadcn-svelte**, per the comment above.

Left to [The Practice session's interface for choosing](05-practice-session-interface.md): exactly how typing behaves. That covers whether a unique match moves on to the next Blank, how Backspace and moving away clear what was typed, and whether that buffer is session state.
