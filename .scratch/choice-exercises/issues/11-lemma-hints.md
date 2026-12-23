# Show each empty Blank's Lemma

Status: closed
Blocked by: 10 (implemented)

## What

A Sentence with many Blanks is hard to read before choosing: nothing says which word goes where. Each empty Blank now shows its Lemma (`der`, `ein`, `europäisch`) as a placeholder, so the learner can read the sentence before opening any dropdown.

Spec: section 1 (Validation, rule 13) and section 5 (A Blank, Explanations).

## Decisions

- **No format or analyzer change.** Format v1 already gives every Blank a `lemma` (spaCy's dictionary form) and a `role`. All 793 Blanks in the stored v1 Articles have both. Of the 262 adjective Blanks, only `hoch` → `hohe` has a Lemma that is not a prefix of its Candidate forms, and that Lemma is right. The Lemma reveals nothing that the Candidate forms do not: the analyzer's suitability check already treats the lexeme as known.
- **Content: the Lemma only.** The role is not shown, because the Lemma already says whether the word is an Artikelwort or an adjective. The alternatives were Lemma + role and the common stem of the Candidate forms (`d–`, `ein–`).
- **Placement: placeholder inside the empty Blank**, serif italic in `text-muted-foreground/50` at the sentence's size. It shows only while the Blank has no choice and the Sentence is not graded. Choosing a form replaces it, and Reset brings it back. The graded view is unchanged.
- **Width:** a Blank is as wide as the longer of its longest Candidate form and its Lemma.
- **Explanation card:** its title gains the Lemma in muted text after the Observed form ("europäischen (europäisch)"), only when the two differ.
- **Dropdown:** unchanged.
- **Validation:** `lemma` is required text. `role` stays unchecked and unused.

The prototype is on the throwaway branch `prototype/lemma-hints` (`/prototype-hints`, from the sidebar in dev). **Verdict:** variant A (the placeholder inside, showing the Lemma) won over a small label below or above the Blank.

## Changes

- `src/lib/blanks.ts`: `lemma` in `BlankSchema` ("its lemma is missing or is not text"). `blankWidth(blank)` gives how many characters a Blank must fit: the longer of its longest Candidate form and its Lemma.
- `src/lib/components/Sentence.svelte`: the placeholder, the width (`blankWidth` + 1 ch) and the Explanation title.
- `GLOSSARY.md`: **Lemma**.
- Spec: rule 13 and section 5. `lemma` leaves the "not used" lists.

## Acceptance criteria

- A Blank without `lemma`, or with a `lemma` that is not text, is refused with "Sentence n, Blank m: its lemma is missing or is not text".
- `blanks.test.ts` covers `blankWidth` when the longest Candidate form wins, when the Lemma wins and when they are equally long.
- `npm test` and `npm run check` pass.
