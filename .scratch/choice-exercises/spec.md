# Spec: choice exercises from analyzer Articles

Status: ready to split into issues
Map: [Choice exercises from analyzer Articles](map.md)

## Summary

Declinator moves from "complete the word after its prefix" to "choose the word's form from its Candidate forms". Articles now come from the external [Declension Analyzer](https://github.com/danrocag/declension_analyzer) and carry an Explanation for every Blank. The language-model explainer, its API key and the Settings page go away.

Terms follow [GLOSSARY.md](../../GLOSSARY.md): **Blank**, **Observed form**, **Candidate form**, **Verdict**, **Distractor**, **Explanation**. "Hole" and the prefix model disappear from code and text. Code identifiers follow the glossary (`Blank`, `candidates`, `observed`, …).

Each section links the ticket holding the decision and its reasoning. This spec states what to build, not why.

## 1. The decl format

Decision: [Format and scope of the move to analyzer Articles](issues/01-format-and-scope.md). Example: [sample-mittelalter.json](sample-mittelalter.json).

The input contract is the analyzer's `format_version: 1` output:

```jsonc
{
  "format_version": 1,
  "title": "Mittelalter",
  "origin": "Wikipedia",
  "sentences": [                       // each Sentence is an array of pieces
    [
      "Als Mittelalter wird in ",       // text: kept verbatim, spaces and punctuation included
      {                                 // a Blank
        "observed": "der",
        "lemma": "der",
        "role": "Artikelwort",
        "correct": { "der": "standard" }, // form -> Verdict ("standard" | "marked")
        "candidates": ["der", "die", "das", "den", "dem", "des"],
        "explanation": ["…", "…"],       // ordered reasoning steps, German
        "topics": ["…"]
      },
      " …"
    ]
  ],
  "rejected": { "too short": 150 }
}
```

### Stored copy

The store saves the imported value as is, plus one top-level field it owns:

- `completed: number[]`: the indices of the completed Sentences. It is absent in a freshly imported file, which means nothing is completed yet. See [Where Sentence completion is stored](issues/02-progress-storage.md).

Fields the app does not use (`lemma`, `role`, `topics`, `rejected`, and any other unknown field) are kept untouched in the stored file. The current `checkArticle` already returns the original value rather than zod's copy. Keep that.

### Validation

A file is refused, and a stored file counts as unreadable, when any of these hold:

1. `format_version` is missing or not `1`.
2. `title` or `origin` is missing or not text.
3. `sentences` is missing, not a list, or empty.
4. A Sentence is not a list of pieces, where each piece is text or a Blank.
5. A Sentence has no Blank.
6. A Blank's `observed` is not text, its `candidates` are not a list of text, `correct` is not a map from text to a Verdict, or `explanation` is not a list of text.
7. A Blank has fewer than two Candidate forms.
8. A Blank's Candidate forms are not distinct (decided in [The Practice session's interface for choosing](issues/05-practice-session-interface.md)).
9. A key of `correct` is not among the `candidates`.
10. `observed` is not a key of `correct`.
11. A Verdict is not `standard` or `marked`.
12. `completed`, when present, is not a list of distinct integers that are valid Sentence indices.

`explanation` may be an empty list. `lemma`, `role`, `topics` and `rejected` are not checked.

The reason names the first problem in the existing style, counting from 1: `Sentence 2, Blank 3: <problem>` for a Blank (counting Blanks, not pieces), `Sentence 2: <problem>` for a Sentence, `title: <problem>` for a field. Old prefix-format files fail rule 1 with the reason "this file is in an old format and must be regenerated with the Declension Analyzer" (wording free).

### Module shape

- `src/lib/words.ts` is replaced by a module for the pieces of a Sentence (suggested name `src/lib/blanks.ts`):
  - zod schemas and types `Blank`, `Verdict` and `Sentence = (string | Blank)[]`;
  - `isBlank`;
  - `gradeOf(blank, form | null): Verdict | "wrong"`;
  - `typeAheadMatches(blank, typed): string[]` (section 3).
- `src/lib/decl.ts` keeps `parseDecl`, `checkArticle` and `ArticleCheck` with the new `ArticleSchema`. Rules 7–12 cross-check fields, so they need `superRefine`/`check`, each emitting an issue with a path that `reasonOf` can turn into the wording above.

## 2. The Article store

Decision: [Where Sentence completion is stored](issues/02-progress-storage.md). ADR-0001 still holds.

`src/lib/articles.ts` keeps its interface, with these changes:

- `getSentence(ref)` returns a `Sentence` (pieces) instead of `Word[]`.
- `markCompleted(ref)` adds `ref.index` to `completed` (creating the list if absent; no duplicates) and writes the file.
- `listArticles()` computes `completed` as `completed.length / sentences.length`.
- `resolve` checks the index against `sentences.length`. Everything that read `article.content` reads `article.sentences`.
- `addArticle` and duplicate detection are unchanged (same title and origin means a duplicate).

Import ([src/routes/+page.svelte](../../src/routes/+page.svelte)): the file dialog accepts the extensions `json` and `decl` (filter name e.g. "Declension Analyzer Article"). The store keeps saving as `.decl`.

Add to [ADR-0001](../../docs/adr/0001-storage-agnostic-article-store.md) a dated note under Consequences: the stored file is the analyzer's output plus a `completed` list of Sentence indices.

## 3. The Practice session

Decision: [The Practice session's interface for choosing](issues/05-practice-session-interface.md). Grading rules: [Grading a choice and when Explanations show](issues/03-grading-and-explanations.md).

`src/lib/practice.svelte.ts` keeps owning the whole flow. It stays testable under plain Vitest with no DOM.

### Dependencies

```ts
type PracticeSessionDeps = {
    store: Pick<ArticleStore, "randomSentence" | "getSentence" | "markCompleted">;
    report: (message: string) => void; // store failures only
};
```

The `explainer` dependency is gone.

### State

| State | Meaning |
|---|---|
| `phase` | `"loading" \| "empty" \| "answering" \| "graded" \| "failed"`, as today |
| `current` | `{ ref, sentence }` or null, as today, with `sentence: Sentence` |
| `answers` | per Blank, in Blank order: the chosen Candidate form as text, or `null` |
| `grades` | only while graded: per Blank, `"standard" \| "marked" \| "wrong"`. An unanswered Blank is `"wrong"`. Otherwise null |
| `allCorrect` | while graded, no Blank is `"wrong"` |
| `active` | the index of the active Blank |
| `typed` | the typed letters (a string, empty when none) |
| `openExplanations` | the Blanks whose Explanation is shown |

Index Blanks by their position among the Blanks, not among the pieces. Today `answers` is keyed by the word's index in the Sentence, so this changes.

Removed: `explanation`, `ExplanationState`, `canExplain`, `explain()`.

### Commands

Outside the phases listed for it, a command does nothing. Async commands never reject, as today.

| Command | Answering | Graded | Effect |
|---|---|---|---|
| `start()` | | | As today, without loading an explainer. |
| `activate(b)` | ✓ | ✓ | Makes Blank `b` active. Clears `typed`. |
| `move(step)` | ✓ | ✓ | `step` is ±1. Stays put at either end, with no wrapping. Clears `typed`. |
| `choose(form)` | ✓ | | Chooses `form` (one of the active Blank's Candidates) for the active Blank. |
| `chooseNth(n)` | ✓ | | Chooses the n-th Candidate (1-based; nothing if out of range), then moves on to the next Blank; on the last Blank it stays. Clears `typed`. |
| `cycle(step)` | ✓ | | Changes the active Blank's choice to the next or previous Candidate (wrapping within the list; from `null`, ↓ gives the first and ↑ the last). Clears `typed`. |
| `type(letter)` | ✓ | | Type-ahead, below. |
| `erase()` | ✓ | | Type-ahead, below. |
| `clearTyped()` | ✓ | | Escape. |
| `submit()` | ✓ | | Allowed with Blanks unanswered. Grades, opens the Explanation of every wrong Blank, activates the first wrong Blank (or leaves `active` if none is wrong), clears `typed`, and marks the Sentence completed if `allCorrect`. |
| `toggleExplanation()` | | ✓ | Opens or closes the active Blank's Explanation. |
| `showAllExplanations()` | | ✓ | Opens every Blank's Explanation. |
| `reset()` | ✓ | ✓ | Clears answers and `typed`, closes all Explanations, activates the first Blank, back to answering. |
| `newSentence()` | any | any | As today. The new Sentence starts with every answer `null`, the first Blank active, `typed` empty and no Explanation open. |

### Type-ahead

- `type(letter)`: let `next = typed + letter`. If some Candidate of the active Blank starts or ends with `next` (ignoring case), set `typed = next` and choose the **first such Candidate in file order**. Otherwise ignore the letter.
- `erase()`: drop the last letter of `typed`. If `typed` is still non-empty, choose its first match again. If it is now empty, keep the current choice.
- A unique match does **not** move on to the next Blank.
- `typed` is cleared by `activate`, `move`, `cycle`, `chooseNth`, `clearTyped`, `submit`, `reset` and `newSentence`. There is no timeout.
- `typeAheadMatches(blank, typed)` returns the matching Candidates in file order (all of them when `typed` is empty). The UI uses it to filter the dropdown.

## 4. Keys

Decision: [Prototype choosing a Candidate form by dropdown and keyboard](issues/04-prototype-choice-ui.md).

`src/lib/shortcuts.ts` stays a pure function from a key press to a command and knows nothing about the session's state. The command type grows from four names to a union carrying arguments, for example `{ name: "move", step: 1 }`, `{ name: "chooseNth", n: 3 }` or `{ name: "type", letter: "m" }`. "Mod" is ⌘ on a Mac and Ctrl elsewhere.

| Key | Command |
|---|---|
| Enter | `submit` (Enter never chooses) |
| Mod+Enter | `newSentence` |
| Mod+R | `reset` |
| Mod+E | `showAllExplanations` |
| ← / → | `move(-1)` / `move(+1)` |
| ↑ / ↓ | `cycle(-1)` / `cycle(+1)` |
| 1–9 | `chooseNth(n)` |
| Space | `toggleExplanation` |
| Backspace | `erase` |
| Escape | `clearTyped` |
| a single letter, umlauts and ß included, with no modifier | `type(letter)` |

As today, presses with Alt and composing presses are ignored. A plain Shift+letter still types (capitals match case-insensitively). Each command applies only in its phases (section 3), so one key map serves both phases. Only one key has two jobs, and it never clashes because the phases differ: Space toggles an Explanation after grading and does nothing while answering.

## 5. The Sentence view

Decision: [Prototype choosing a Candidate form by dropdown and keyboard](issues/04-prototype-choice-ui.md). The chosen variant is B on the throwaway branch `prototype/choice-ui`. To see it, run `/sentence?variant=B` on that branch.

`src/lib/components/Sentence.svelte` renders state and calls commands. It holds no flow logic. **Build it from shadcn-svelte components**, adding missing ones with the shadcn-svelte CLI (likely Popover + Command for the dropdown, Badge, Collapsible or Card for an Explanation). The prototype's hand-rolled elements are not to be copied.

- **Running text.** Text pieces render verbatim, spaces and punctuation included, as prose (no chips).
- **A Blank** is a slot in the line, at least as wide as its longest Candidate form. It shows the chosen form or stays empty. Clicking a Blank calls `activate(b)`, and after grading also `toggleExplanation()`.
- **Active Blank.** It is highlighted. While answering, its dropdown is always open beneath it, and no other Blank has one open. The dropdown lists `typeAheadMatches(blank, typed)` with their numbers 1–9 (the number of each form's position among *all* Candidates, so the keys stay stable). It shows `typed` at its top when non-empty and highlights the current choice. Clicking a form calls `choose(form)`.
- **After grading:**
  - *standard*: green.
  - *marked*: amber, with a short note that the form is marked (e.g. "markiert").
  - *wrong*: red, showing the chosen form struck through (or "—" if none) followed by the Observed form.
- **Explanations** open inline: the line breaks under the Blank and shows a full-width box with the Observed form, what the learner chose if wrong or marked, and the steps as a numbered list. An empty `explanation` shows "Keine Erklärung." (wording free).
- **Command row:** Submit (↵), Reset (Mod R), New sentence (Mod ↵), All explanations (Mod E). The last is shown as unavailable while answering. The Explain button, its "add an API key" toast and the `canExplain` styling go.
- The existing "All correct!" toast and focus handling stay where they still apply. There is no text input to focus any more.

## 6. Removals

Decision: [Format and scope of the move to analyzer Articles](issues/01-format-and-scope.md).

- `src/lib/explain.ts` and `explain.test.ts`.
- `src/lib/settings.ts`, `settings.tauri.ts`, `settings.test.ts`, the `src/routes/settings/` page, and the Settings item in `src/lib/app-sidebar.svelte`. An existing `settings.json` in AppData is left on disk and ignored.
- `src/routes/sentence/+page.svelte` stops building an explainer.
- `words.ts` and `words.test.ts` (replaced, section 1). `Hole`, `prefix`, `full` and `isCorrectAnswer` disappear.
- [ADR-0002](../../docs/adr/0002-api-key-in-frontend-settings.md): set `Status: Superseded`, with a line saying Explanations now come with the Article (link this spec or a new ADR if one is written).
- The "Explanation" entry for the old Casus/Genus/Numerus table is already rewritten in the glossary. Nothing else to change there.

The Tauri fs permissions stay, because the store still needs them.

## 7. Tests

Each module is tested through its interface, as today:

- **Format** (`decl.test.ts`): one case per validation rule, checking the reason's wording and position. One test checks that unknown fields survive. One test checks that an old prefix-format file is refused.
- **Pieces of a Sentence** (`blanks.test.ts`): `gradeOf` for standard, marked, wrong and `null`. `typeAheadMatches` for start matches, end matches, case, order and the empty string.
- **Store** (`articles.test.ts`): `completed` absent, then added, then not duplicated; the listed completion fraction; a stale ref against `sentences`.
- **Session** (`practice.test.ts`): rewrite the fixtures to the new Sentence shape. Cover every command in every phase, including the no-op cases; type-ahead (ignored letters, `erase` to empty keeps the choice, what clears `typed`); submit with empty Blanks; the active Blank and open Explanations after `submit`, `reset` and `newSentence`; completion only when no Blank is wrong.
- **Keys** (`shortcuts.test.ts`): the whole table in section 4, on Mac and elsewhere, including Shift+letter, umlauts and the ignored presses.

Fixtures: build small hand-made Blanks in the tests (a two-Candidate Blank and a Blank with a *marked* form are enough). The analyzer sample may be used for one end-to-end parse test, copied next to the tests rather than read from `.scratch/`.

## 8. Suggested slicing

Suggested order. Each slice should leave the app building and its tests green.

1. **Remove the language-model explainer and Settings** (section 6, except `words.ts`). This one is independent of the rest.
2. **New format, store and basic choosing**: sections 1–2, plus a minimal session and view in which a Blank is chosen with the mouse, submitted, graded, and wrong Blanks show their Observed form and Explanation. The prefix model goes.
3. **Keyboard: active Blank, move, cycle, chooseNth**, with the key map (sections 3–4) and the always-open dropdown (section 5).
4. **Type-ahead**: `type`, `erase`, `clearTyped`, `typeAheadMatches`, and the filtered dropdown.
5. **Explanation controls**: `toggleExplanation`, `showAllExplanations`, the command row, and the marked/wrong presentation polish.

## Out of scope

- Using `topics`, `lemma`, `role` or `rejected` (statistics, filtering, spaced repetition).
- Migrating old prefix-format decl files.
- Changes to the analyzer itself, apart from writing `format_version`, which is your job on the analyzer side.
