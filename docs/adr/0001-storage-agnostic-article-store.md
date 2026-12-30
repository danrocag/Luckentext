# 1. Storage-agnostic Article store over files

Date: 2026-11-10
Status: Accepted, partly superseded by [ADR-0003](0003-progress-separate-from-articles.md)

## Context

Articles are stored as one `.decl` JSON file each in the app data directory, with each Sentence's completion flag inside the same file. The storage rules were repeated across the functions of `src/lib/db.ts` and could not be tested without Tauri.

Two future changes are plausible:

- Articles may come from sources other than decl files.
- Local storage may move to SQLite once progress is richer than one boolean per Sentence (attempt history, per-Hole error counts, spaced repetition, queries such as "a random Sentence I have not completed").

A database is not worth its dependency and migration today, with a handful of Articles and a single boolean of progress.

## Decision

The Article store has two layers.

- **A storage-agnostic public interface.** It speaks only `Article`, `ArticleRef` and `SentenceRef`. `ArticleRef` is opaque and minted by the store. No filename, path or decl text crosses the interface.
- **An internal filesystem seam** (`list`, `read`, `write`) with a Tauri adapter and an in-memory adapter. The filename behind an `ArticleRef` is a detail of this layer.

New sources feed the store through `addArticle(article)`. Reading and parsing a decl file is one importer built on top of it, outside the store.

Local storage stays as files. Completion stays inside the Article file.

## Consequences

- A new source only has to produce an `Article` value.
- Moving to SQLite later replaces the inside of the store. The routes and the practice session do not change.
- That move discards the filesystem seam and its in-memory adapter. Tests survive because they go through the public interface, but they will need a new fake underneath.
- Because completion lives in the Article file, an Article's content cannot be replaced without touching its progress. Importing an Article whose title and origin match an existing one is therefore refused.
- The store is the only place completion progress lives. A remote database of Articles would be an import source, not a second store.
- 2026-12-20: The stored file is the Declension Analyzer's output (`format_version: 1`) kept as is, plus one top-level field the store owns: `completed`, the list of indices of the completed Sentences. It is absent until a Sentence is completed. See [the choice-exercises spec](../../.scratch/choice-exercises/spec.md).
- 2026-12-30: Completion no longer lives in the Article file, and importing an Article that already exists can replace it. See [ADR-0003](0003-progress-separate-from-articles.md).
