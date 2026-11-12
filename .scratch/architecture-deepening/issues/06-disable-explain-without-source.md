# Disable Explain when no explanation source is configured

Status: ready-for-agent
Strength: Worth exploring
Dependency category: in-process
Blocked by: 03 (implemented)

## Problem

After issue 03, pressing Explain with no API key in settings fails with a `no-key` error telling the learner to add a key in Settings. The button and its ⌘E / Ctrl+E shortcut look available although they cannot work.

The practice session does not know about settings. It receives a bare `explain(words)` function, so it has no way to tell whether an explanation can be requested.

## Design

### Availability

- Explain is available when the saved API key is non-blank, and only then. The model always has a default, so it never makes Explain unavailable. Nothing anticipates a second source that needs no key.

### One nullable dependency

- `explain.ts` exports `type Explain = (words: Word[]) => Promise<ExplanationEntry[]>`.
- `loadExplainer({ fetch, settings })` in `src/lib/explain.ts` reads settings once. It returns `null` when the key is blank, and otherwise the explainer from `createExplainer`.
- The 03 explainer is unchanged. It still reads settings on every call and keeps `no-key` as its fallback.
- `PracticeSessionDeps.explain` is replaced by `explainer: () => Promise<Explain | null>`. There is no separate availability flag next to it, so the session cannot hold an explain function it should not call.

### Practice session

- `start()` resolves `explainer` alongside loading the first Sentence. Creating the session still does no I/O.
- The session exposes `canExplain`. It is false until `explainer` resolves to a function, with no separate "checking" state.
- `explain()` does nothing while there is no explainer.
- If `explainer` rejects, the session treats it as `null` and passes the message to `report` once. `start()` still never rejects.
- A session resolves its explainer once. Settings and Sentence are separate routes, so returning from Settings remounts the Sentence page, and the new session picks up a newly saved key with no restart.

### View

- While `!session.canExplain`, the Explain button looks disabled (`aria-disabled` and a muted style) but stays clickable.
- Clicking it, or pressing ⌘E / Ctrl+E, shows a `svelte-sonner` toast: "Add an OpenRouter API key in Settings", with an action that navigates to `/settings`.
- The decision sits in the view's `explain` handler, which the button and the shortcut share. It does not go through `report`, which is a modal dialog.

### Wiring

`src/routes/sentence/+page.svelte` passes `explainer: () => loadExplainer({ fetch, settings })` with the default settings instance.

## Acceptance criteria

- With no key in settings, the Explain button looks disabled, and clicking it or pressing the shortcut shows the toast pointing to Settings without sending a request.
- After saving a key in Settings and returning to the Sentence page, Explain works without restarting the app.
- Practice session tests with no DOM cover: `canExplain` is false with a `null` explainer and before it resolves; `explain()` does nothing without an explainer; a rejecting `explainer` reports once and leaves `canExplain` false.
- `src/lib/explain.test.ts` covers `loadExplainer` returning `null` for a blank key and a working explainer otherwise.
- The toast itself is not tested.
- `npm test` and `npm run check` pass.

## Comments

- 2026-11-12: Split out of issue 03 while grilling it with Daniel. Issue 03 keeps Explain enabled and reports `no-key`.
- 2026-11-12: Grilled with Daniel. All three open questions are resolved above: availability means a non-blank key, the session takes one nullable `explainer` dependency in place of `explain` plus a flag, and Explain counts as unavailable until that resolves. The disabled state explains itself with a toast.
