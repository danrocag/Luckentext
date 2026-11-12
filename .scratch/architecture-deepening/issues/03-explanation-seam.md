# Put a seam at the explanation module

Status: ready-for-agent
Strength: Worth exploring
Dependency category: ports & adapters

## Problem

`fetch_explanation` in `src/lib/explain.ts` already has a small interface, so the module should stay. The friction is behind that interface.

- The URL, model and API key are module constants.
- It calls global `fetch` directly, so prompt building and response handling can't be tested without the network.
- The response is cast to `ExplanationEntry[]` without validation.
- The returned `word` field is never matched back to the Sentence's Holes.
- `src/routes/settings/+page.svelte` is empty, so there is nowhere to configure any of this.

## The committed key

An OpenRouter key is hardcoded in `src/lib/explain.ts` and was committed in 6c18367.

- This issue deletes the literal from the source. It adds no fallback constant and no environment variable.
- This issue does not rotate the key or rewrite git history. Daniel will disable the key before the project goes on the internet. Do not treat this as a blocker or a first step.

## Design

### Settings module

- `src/lib/settings.ts` holds the settings type, its zod schema, and a factory over a file seam with an in-memory adapter, like `createArticleStore` over `ArticleFiles`.
- `src/lib/settings.tauri.ts` holds the Tauri adapter and the app's default instance, like `src/lib/articles.tauri.ts`. It stores one `settings.json` in AppData, next to the `db` directory, through `@tauri-apps/plugin-fs`. The existing AppData permissions cover it, and no new Tauri plugin is added.
- Settings are `{ apiKey: string, model: string }`. The defaults are an empty key and `anthropic/claude-haiku-5.5`.
- The interface is `load()` and `save(settings)`.
- A missing file loads as the defaults. An unreadable or invalid file falls back to the default field by field and raises no error.
- An empty or blank model loads as the default model. The key is trimmed on save.
- The URL is not a setting.

### Explainer

- `createExplainer({ fetch, settings })` in `src/lib/explain.ts` returns `(words: Word[]) => Promise<ExplanationEntry[]>`. This is the function type the practice session already takes, so `src/lib/practice.svelte.ts` does not change.
- `fetch` is the injected seam: global `fetch` in production and a fake function returning a `Response` in tests.
- `settings` is a function returning the current settings. The explainer calls it on every request, so a saved change applies to the next explanation without a restart.
- Creating the explainer does no I/O.
- `fetch_explanation` is removed.

### OpenRouter specifics

- Inside `explain.ts`, one internal object holds everything specific to OpenRouter: the URL, the headers, the request body, where the content sits in the response, and how the error body reads.
- The prompt, the schema, the matching and the errors stay outside that object.
- No provider interface is exported and there is no provider setting. The split exists so that a second source later is a second object plus a setting.

### Validation

- Add `zod` (version 4) as a dependency.
- One zod schema for the entry list is the single source of the JSON Schema sent as `response_format`, the check on the response, and the `ExplanationEntry` type.
- Before relying on the generated JSON Schema, verify that it satisfies OpenRouter's strict mode. If it does not, keep the hand-written `response_format` and use zod for the response check only.
- zod covers the explanation response and the settings file. The guards in `src/lib/words.ts` and `src/lib/decl.ts` are issue 05.

### Matching entries to Holes

- The prompt keeps the `[[ ]]` markup and additionally asks for one entry per marked word, in order of appearance.
- Entries are matched to the Sentence's Holes by position.
- A response whose entry count differs from the Sentence's Hole count is `malformed`.
- Each returned entry's `word` is the Hole's `full`, not the model's text, so the table in `Sentence.svelte` needs no change.
- The model's `word` stays in the schema but is not compared with the Hole.
- A Sentence with no Holes returns an empty list without sending a request.

### Errors

The explainer throws `ExplanationError`, an `Error` subclass with a `kind`, mirroring `ArticleStoreError`.

- **`no-key`**: the key in settings is empty. No request is sent. The message tells the learner to add an OpenRouter API key in Settings.
- **`network`**: `fetch` rejected, or the request passed the 30-second timeout set with `AbortSignal.timeout`.
- **`http`**: the status is not 200. The error carries the status and OpenRouter's error message when the body has one.
- **`malformed`**: the body is not JSON, the content is missing or fails the schema, or the entry count is wrong.

The Explain button stays enabled when no key is set. Disabling it is issue 06.

### Settings page

`src/routes/settings/+page.svelte`:

- A key field: a password input with a show toggle.
- A model field: free text.
- A Save button that writes both fields and confirms with a toast.
- No "test connection" button.

### Wiring

`src/routes/sentence/+page.svelte` builds the explainer from global `fetch` and the default settings instance, and passes it to the practice session as `explain`.

### Tests

Plain Vitest, no network and no DOM.

`src/lib/explain.test.ts`, through `createExplainer` with a fake `fetch`:

- The request carries the key, the model and the prompt with the Holes marked.
- A valid response returns entries whose `word` is each Hole's `full`.
- A body that fails the schema is `malformed`.
- A wrong entry count is `malformed`.
- A non-200 status is `http` with the status and message.
- An empty key is `no-key` and `fetch` is not called.
- A rejected `fetch` and a timed-out request are `network`.
- A setting changed between two calls is used by the second call.

`src/lib/settings.test.ts`, through the in-memory adapter:

- A missing file loads the defaults.
- A saved value loads back.
- An invalid file falls back field by field.

`src/lib/practice.test.ts` changes only where it asserts the old string form of the failure.

### Docs

- Add **Explanation** to `GLOSSARY.md`: for each Hole of a Sentence, its Casus, Genus and Numerus, and why that Casus applies.
- Add `docs/adr/0002-*.md` recording that the API key is held in frontend settings and not behind a Tauri command, with the trade-off: the key is readable by the webview and stored in plain text in AppData, in exchange for no Rust code and a module testable with a fake `fetch`.

## Acceptance criteria

- No API key in the source.
- The key and the model are entered on the settings page and survive an app restart.
- A changed setting applies to the next explanation without a restart.
- The tests listed above exist and pass.
- A malformed response produces an `ExplanationError` rather than a bad cast.
- The explanation table shows one row per Hole, in Sentence order, with the Hole's own word.
- "Explanation" is defined in `GLOSSARY.md` and ADR 2 exists.
- `npm test` and `npm run check` pass.

## Comments

- 2026-11-12: Grilled with Daniel. All four open questions are resolved above: the key is entered in settings, entries are matched to Holes by position, git history is not rewritten, and the interface is the one under Design. Two follow-ups were split out: issue 05 (zod for the decl guards) and issue 06 (disable Explain when no key is set).
