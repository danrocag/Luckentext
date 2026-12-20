# Where Sentence completion is stored

Type: grilling
Status: resolved

## Question

In the analyzer format each Sentence is a bare array, so the old per-Sentence `completed` flag has nowhere to go. Where does completion live?

## Answer

Settled while charting the map (2026-12-20).

The stored copy of an Article gets a top-level `completed: number[]` beside `sentences`. It holds the indices of the completed Sentences. A freshly imported file has no `completed`, which means nothing is completed yet.

- Completion still lives in the Article file, so ADR-0001 holds. It gets a note that the stored file is the analyzer's output plus `completed`.
- Validation: if `completed` is present, it must be a list of distinct, in-range integer indices. It is optional on import.
- The analyzer's format is unchanged.
