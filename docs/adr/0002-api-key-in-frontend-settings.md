# 2. The API key is held in frontend settings

Date: 2026-11-12
Status: Superseded

Superseded on 2026-12-20: Explanations now come with the Article, from the Declension Analyzer, so there is no language model, API key or Settings page any more. See [the choice-exercises spec](../../.scratch/choice-exercises/spec.md).

## Context

An Explanation is requested from a language model through OpenRouter, which needs an API key. The key used to be a constant in `src/lib/explain.ts`. It has to come from the learner instead, and the code that uses it should be testable without the network.

Two places could hold the key and send the request:

- **The frontend.** The key is a setting stored through `@tauri-apps/plugin-fs`, and the webview calls OpenRouter with `fetch`.
- **A Tauri command.** The key is kept on the Rust side, possibly in the OS keychain, and the webview only asks for an Explanation.

## Decision

The key is held in frontend settings. `src/lib/settings.ts` stores `{ apiKey, model }` as one `settings.json` in AppData, and `createExplainer` in `src/lib/explain.ts` reads the settings on every request and calls OpenRouter with an injected `fetch`.

## Consequences

- The key is readable by the webview, and it is stored in plain text in AppData.
- There is no Rust code and no new Tauri plugin or permission.
- The explainer is tested with a fake `fetch`, and the settings through an in-memory file.
- A saved setting applies to the next Explanation without a restart.
- Moving the key behind a Tauri command later replaces the settings adapter and the `fetch` passed to the explainer. The practice session does not change.
