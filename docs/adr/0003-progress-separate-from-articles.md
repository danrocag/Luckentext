# 3. Progress is stored separately from Articles

Date: 2026-12-30
Status: Accepted

Replaces the part of [ADR-0001](0001-storage-agnostic-article-store.md) that keeps completion inside the Article file.

## Context

A read-only web version is planned, served as static files from GitHub Pages. There the Articles cannot be written to, and Progress has to live in the learner's browser. On the desktop, keeping completion inside the Article file also meant that an Article could not be replaced with a newer version without losing its Progress.

Once the two are separate, an Article can change while its Progress stays: through a replacement on the desktop, or a redeployment on the web. A Sentence's index is then no longer a safe way to identify it, because one Sentence added or removed shifts all the later ones.

## Decision

- Progress is stored apart from Articles, one record per Article, under the Article's `ArticleRef`. On the desktop that is a file in AppData, not `localStorage`, which `tauri dev` and the built app would not share.
- A record holds the **original text** of each completed Sentence, not its index: `{ "version": 1, "completed": ["…"] }`.
- The Article store stays the only public interface to both. It is built from two internal seams, one for Article files and one for Progress. The read-only `ArticleStore` lists, reads and marks Sentences completed. `EditableArticleStore` extends it with adding, replacing and deleting Articles.

Rejected: identifying an Article by title and origin, or by a hash of its content. Deleting an Article deletes its Progress, so the ref is enough, and a hash would lose all Progress on every regeneration.

## Consequences

- Replacing an Article keeps its ref, and so the Progress of every Sentence whose text is unchanged.
- Completed texts that match no Sentence are kept but ignored. They count again if the Sentence comes back.
- Two Sentences with the same text in one Article are completed together.
- Refs can be reused, so leftover Progress could pass to an unrelated Article. Deleting therefore removes the Progress before the Article, and adding a new Article clears any Progress under its ref.
- On the web, renaming a published Article's file resets its Progress.
- Damaged Progress is treated as empty and overwritten by the next completion. A failure to read it is reported, and nothing is overwritten.
- The stored Article is the Declension Analyzer's output, with no field owned by the store.
