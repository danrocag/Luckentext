# Format and scope of the move to analyzer Articles

Type: grilling
Status: resolved

## Question

What does the app take as input once Articles come from the Declension Analyzer, and what of the old app goes?

## Answer

Settled while charting the map (2026-12-20).

- **Source.** Articles are produced by the external Declension Analyzer (https://github.com/danrocag/declension_analyzer). Its `format_version: 1` output is the input contract. If the app needs a change to the format, the change is made in the analyzer, not worked around in the app. The analyzer will write `format_version` if it does not already. See [the sample](../sample-mittelalter.json).
- **Old decl files are dropped.** The prefix format is not supported and not migrated. Importing an old file is refused with a reason, and stored old files count as unreadable.
- **The LLM explainer goes.** `explain.ts`, the OpenRouter request, the API-key and model Settings page, and the "no source configured" handling from architecture-deepening issue 06 are all removed. ADR-0002 is marked superseded when the code goes.
- **New fields are kept, not used.** `topics`, `lemma`, `role` and `rejected` stay in the stored file but the app does nothing with them. Using them (per-topic statistics, filtering) is a later effort.
- **Validation.** A file is refused when:
  - `format_version` is not 1;
  - `sentences` is empty;
  - a Sentence has no Blank;
  - a Blank has fewer than two Candidate forms;
  - a key of `correct` is not among `candidates`;
  - `observed` is not a key of `correct`;
  - a Verdict in `correct` is not `standard` or `marked`.

  Reasons keep the existing "Sentence 2, Blank 3: …" style. `explanation` may be an empty list. `topics`, `lemma`, `role` and `rejected` are not checked.
- **Import dialog** accepts `.json` and `.decl`. The store keeps saving as `.decl`.
- **Glossary.** The analyzer's terms replace the old ones: Hole → Blank, plus Observed form, Candidate form, Verdict and Distractor. Explanation means one Blank's reasoning steps. See `GLOSSARY.md`. Code identifiers follow the glossary.

## Comments

- 2026-12-20: One more validation rule, decided in [The Practice session's interface for choosing](05-practice-session-interface.md#answer): a Blank's Candidate forms must be distinct.
