# Put a seam at the explanation module

Status: needs-triage
Strength: Worth exploring
Dependency category: ports & adapters

## Problem

`fetch_explanation` in `src/lib/explain.ts` already has a small interface, so the module should stay. The friction is behind that interface.

- The URL, model and API key are module constants.
- It calls global `fetch` directly, so prompt building and response handling can't be tested without the network.
- The response is cast to `ExplanationEntry[]` without validation.
- The returned `word` field is never matched back to the Sentence's Holes.
- `src/routes/settings/+page.svelte` is empty, so there is nowhere to configure any of this.

## Security: do this first

An OpenRouter key is hardcoded in `src/lib/explain.ts` and was committed in 6c18367. It ships in the built app. Rotating it is a human step and shouldn't wait for this refactor. Removing it from the source does not remove it from git history.

## What should move behind the seam

Credential and model lookup, response validation, and HTTP status and error mapping. Two adapters justify the seam: HTTP in production and a fake transport in tests.

## Acceptance criteria

- No API key in the source.
- Tests cover prompt construction, a valid response, a malformed response and an HTTP failure through a fake transport.
- A malformed response produces a defined error rather than a bad cast.

## Open questions

- Where should the key live: entered in settings, or kept out of the frontend behind a Tauri command?
- Should entries be matched to Holes, or displayed as returned?
- Does the git history need rewriting before the repo is ever pushed?
- The interface still needs a design pass.
