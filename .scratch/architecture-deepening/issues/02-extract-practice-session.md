# Extract the practice session from Sentence.svelte

Status: ready-for-agent
Strength: Strong
Dependency category: in-process
Blocked by: 01 (implemented)

## Problem

The practice flow lives in the script block of `src/lib/components/Sentence.svelte`, where nothing can call it without a DOM.

- Answers are scraped from the DOM with `querySelectorAll("input")` and `data-index`.
- Identity is split. `src/routes/sentence/+page.svelte` owns `ref`, while `Sentence.svelte` assigns to its non-bindable `words` prop, so the page's `words` stays `[]`.
- The page's `sentence_state` is unused, and `State` is declared twice in `Sentence.svelte`.
- e1b44eb removed side effects from inside a `$derived` and fixed a shadowed `ref` that marked the wrong Sentence. Nothing guards against either returning.

Answer checking itself already lives in `src/lib/words.ts`.

## Design

### Architecture

```mermaid
flowchart TD
    subgraph Route["src/routes/sentence/+page.svelte (wiring only)"]
        Page["creates session, calls start()"]
    end

    subgraph View["src/lib/components/Sentence.svelte (rendering only)"]
        UI["reads state, calls commands<br/>preventDefault on submit"]
    end

    subgraph Session["src/lib/practice.svelte.ts"]
        PS["createPracticeSession(deps)<br/>───<br/>state: phase, current {ref, words},<br/>answers, grades, allCorrect, explanation<br/>───<br/>start · setAnswer · submit · reset<br/>newSentence · explain"]
    end

    subgraph Deps["Injected dependencies"]
        Store["store: Pick&lt;ArticleStore,<br/>randomSentence · getSentence · markCompleted&gt;"]
        Explain["explain(words) → ExplanationEntry[]"]
        Report["report(message)"]
    end

    Words["src/lib/words.ts<br/>isCorrectAnswer"]
    Tauri["src/lib/articles.tauri.ts<br/>default articles instance"]
    ExplainMod["src/lib/explain.ts<br/>(issue 03 reshapes)"]
    Dialog["@tauri-apps/plugin-dialog<br/>message"]

    Page -->|"session prop"| UI
    Page -->|"constructs with"| PS
    UI -->|"commands"| PS
    PS -.->|"reactive state"| UI
    PS --> Store
    PS --> Explain
    PS --> Report
    PS --> Words
    Tauri -.->|"provides"| Store
    ExplainMod -.->|"provides"| Explain
    Dialog -.->|"provides"| Report

    subgraph Tests["practice.test.ts (plain Vitest, no DOM)"]
        T["real store over createMemoryArticleFiles<br/>+ deferred wrappers for race tests<br/>+ fake explain + report spy"]
    end
    T -->|"drives"| PS
```

### Module

- `createPracticeSession(deps)` in `src/lib/practice.svelte.ts`. It is a factory returning closures, like `createArticleStore`, and it holds its state in Svelte 5 runes (`$state`, `$derived`), so it runs under plain Vitest without a DOM.
- Constructing a session does no I/O. The first Sentence is loaded by an explicit `start()`, which the page calls.
- Add **Practice session** to `GLOSSARY.md`: one learner working through Sentences one at a time, answering, grading, resetting and moving on.

### Dependencies

```ts
{
  store: Pick<ArticleStore, "randomSentence" | "getSentence" | "markCompleted">;
  explain: (words: Word[]) => Promise<ExplanationEntry[]>;
  report: (message: string) => void;
}
```

- `explain` is a bare function, so issue 03 can reshape `src/lib/explain.ts` without touching the session.
- The page wires `report` to Tauri's `message` dialog. Error modes are redesigned in issue 04.

### State

- **Phase**: `loading | empty | answering | graded | failed`. `empty` means the store has no readable Article.
- **Current Sentence**: a single `current: { ref, words }` value, always replaced in one assignment. The session is its only owner. The page holds no `words`, `ref`, `sentence_state` or `no_articles`.
- **Answers**: one entry per Hole index, set through `setAnswer(index, text)`, all `""` when a Sentence loads. Nothing is read from the DOM.
- **Grades**: only in `graded`, `grades: (boolean | null)[]` aligned with `words` (`null` for a plain word), and `allCorrect: boolean`. Outside `graded` there are no grades, so "no answer submitted" cannot be graded as a blank answer, while a real blank answer to a zero-ending Hole is an ordinary `""` that grades correct.
- **Explanation**: none, loading, or loaded with entries. It runs alongside the phase.

### Phases

```mermaid
stateDiagram-v2
    [*] --> loading: start()

    loading --> answering: Sentence loaded
    loading --> empty: no readable Article
    loading --> failed: load failed and no previous Sentence
    loading --> answering: load failed, previous Sentence was answering
    loading --> graded: load failed, previous Sentence was graded

    answering --> graded: submit (markCompleted if all correct)
    graded --> answering: reset (clears answers, keeps explanation)
    answering --> answering: reset (clears answers, keeps explanation)

    answering --> loading: newSentence (discards explanation)
    graded --> loading: newSentence (discards explanation)
    empty --> loading: newSentence
    failed --> loading: newSentence
    loading --> loading: newSentence (latest wins, stale response dropped)

    note right of graded
        submit here does nothing
    end note
```

### Commands

Any command used outside the phases listed for it does nothing.

- **`submit()`**: only while `answering`. It grades every Hole with `isCorrectAnswer` and enters `graded`. If every Hole is correct, which includes a Sentence with no Holes, it calls `markCompleted(current.ref)` once. A rejection is reported through `report`; the Sentence stays graded and green, and nothing retries. A second Submit, or pressing Enter, while `graded` does nothing.
- **`reset()`**: only while `answering` or `graded`. It clears every answer to `""` and returns to `answering`. It keeps the explanation, whether loaded or in flight, because the explanation is about the Sentence, not the answers. This changes current behaviour, which clears it.
- **`newSentence()`**: allowed in every phase. Each call takes a fresh token, and only the latest call's response is applied; earlier responses are dropped. It discards the explanation. If the load fails (including `"stale-ref"`), it reports the error and returns to the previous Sentence and phase, or enters `failed` if there was none. `null` from `randomSentence` enters `empty`.
- **`explain()`**: does nothing while `loading`, `empty` or `failed`, or while an explanation is in flight or loaded. On failure it reports and returns to none, so it can be retried. A response that arrives after the Sentence has changed is dropped.
- **`setAnswer(index, text)`**: only while `answering`.

### Wiring

- `src/routes/sentence/+page.svelte` creates the session with the default `articles` instance, `fetch_explanation` and `message`, calls `start()`, and passes `session` as the only prop. It shows the "import an Article first" message from the `empty` phase.
- `src/lib/components/Sentence.svelte` renders from the session's state and calls its commands. It contains no grading or flow logic, calls `preventDefault` in `onsubmit`, and no longer declares `State`.

### Tests

`src/lib/practice.test.ts`, under plain Vitest:

- Most tests use the real `createArticleStore` over `createMemoryArticleFiles` with an injected `random`.
- Out-of-order tests wrap the store, and use a fake `explain`, with deferred promises so each test controls the order of resolution.
- `report` is a spy.

## Known bugs in this area

All five are fixed by this issue.

- A second Submit re-reads inputs that no longer carry `data-index`, so `submitted` has only a `NaN` key. Every Hole then grades as a blank answer: normal Holes turn red and zero-ending Holes turn green. Fixed because answers live in the session and Submit does nothing while `graded`.
- Overlapping "New sentence" calls can leave `ref` and `words` mismatched, so `mark_completed` marks the wrong Sentence. Fixed by the single `current` value and latest-wins tokens.
- An explanation still in flight after Reset or New sentence lands on the next Sentence. Fixed because responses for a Sentence that is no longer current are dropped. After Reset it is still the same Sentence, so the explanation is kept by design.
- `mark_completed(ref).then()` swallows rejections. Fixed by reporting through `report`.
- The form's `onsubmit` has no `preventDefault`, so pressing Enter may navigate. This has not been confirmed at runtime. Fixed by calling `preventDefault`.

## Acceptance criteria

- Grading, resubmit, reset, new sentence and out-of-order responses (Sentence loads and explanations) are tested with no DOM.
- Grading tells "no answer submitted" apart from a blank answer, because a blank answer is correct for a zero-ending Hole.
- `ref` and `words` have one owner, the session.
- `Sentence.svelte` contains no grading or flow logic.
- Failures from loading, `markCompleted` and `explain` reach `report`, and this is covered by tests.
- The bugs above are fixed.
- "Practice session" is defined in `GLOSSARY.md`.
- `npm test` and `npm run check` pass.

## Comments

- 2026-11-11: Grilled with Daniel. Both open questions are resolved above: a second Submit does nothing, and the interface is the one under Design.
- 2026-11-11: Implemented, not yet committed. `npm test` and `npm run check` pass. The route has not been exercised in the running Tauri app; a throwaway happy-dom test, not kept, mounted `Sentence.svelte` and the route over a real session instead. Six things go beyond the text above. `current` stays on screen with its inputs disabled while the next Sentence loads, and its answers survive a failed load. `failed` shows "No Sentence could be loaded." with a New sentence button. `start()` does nothing once a load has begun. A stale failure, from a load or an explanation, is dropped without a report, like a stale response. `report` gets an `Error`'s message, a thrown string as it is, or "Something went wrong." for anything else. The async commands resolve once their work is applied or dropped and never reject, so tests can await them.
