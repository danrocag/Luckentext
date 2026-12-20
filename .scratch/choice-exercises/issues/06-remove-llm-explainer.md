# Remove the language-model explainer and Settings

Status: ready-for-agent
Blocked by:

## What

Explanations will come with the Article (see [the spec](../spec.md)), so the OpenRouter explainer, its API-key settings and the Settings page go. This slice removes them while the app is still on the old prefix format. Practice keeps working, just with no Explain button.

Spec: section 6 (Removals), except the `words.ts` items, which belong to [New format, store and choosing a form by mouse](07-new-format-and-choosing.md).

## Changes

- Delete `src/lib/explain.ts`, `src/lib/explain.test.ts`, `src/lib/settings.ts`, `src/lib/settings.tauri.ts`, `src/lib/settings.test.ts` and `src/routes/settings/`.
- Remove the Settings item from `src/lib/app-sidebar.svelte`.
- `src/lib/practice.svelte.ts`: drop the `explainer` dependency, `canExplain`, `ExplanationState`, `explanation` and `explain()`. The dependencies become `store` and `report`. `newSentence` no longer discards an explanation. Keep everything else as it is.
- `src/lib/components/Sentence.svelte`: remove the Explain button, its toast pointing to Settings, and the explanation table.
- `src/lib/shortcuts.ts`: drop the `explain` command and Mod+E for now. [Show and hide Explanations after grading](10-explanation-controls.md) brings Mod+E back as `showAllExplanations`.
- `src/routes/sentence/+page.svelte`: stop building an explainer.
- `docs/adr/0002-api-key-in-frontend-settings.md`: set `Status: Superseded`, with one line saying Explanations now come with the Article and linking `.scratch/choice-exercises/spec.md`.
- Leave the Tauri fs permissions and any existing `settings.json` on disk alone.

## Acceptance criteria

- No source file imports `explain` or `settings` any more, and `grep -ri openrouter src` finds nothing.
- The sidebar has no Settings item, and `/settings` is gone.
- A Sentence can still be answered, submitted, reset and replaced as before.
- `practice.test.ts` and `shortcuts.test.ts` no longer test explanation behaviour; the remaining tests pass.
- ADR-0002 is marked superseded.
- `npm test` and `npm run check` pass.
