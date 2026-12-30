# Spec: separate Progress, and deleting and replacing Articles

Status: split into issues (see the end)

## Summary

Progress moves out of the Article files into its own records. On top of that, an Article can be deleted, and importing one that already exists can replace it while keeping its Progress. This prepares for a read-only web version, which is not part of this work.

Terms follow [GLOSSARY.md](../../GLOSSARY.md). The storage decision and its reasons are in [ADR-0003](../../docs/adr/0003-progress-separate-from-articles.md); this spec states what to build.

## 1. The Article store

`src/lib/articles.ts`:

```ts
/** All the web version will need. The Practice session uses a subset of it. */
type ArticleStore = {
    listArticles(): Promise<{ articles: ArticleMetadata[]; unreadable: number }>;
    getSentence(ref: SentenceRef): Promise<Sentence>;
    markCompleted(ref: SentenceRef): Promise<void>;
    randomSentence(): Promise<SentenceRef | null>;
};

/** Editable store for use in desktop */
type EditableArticleStore = ArticleStore & {
    addArticle(article: Article): Promise<ArticleRef>;
    replaceArticle(article: Article): Promise<ArticleRef>;
    deleteArticle(ref: ArticleRef): Promise<void>;
};
```

Internal seams:

```ts
type ArticleFiles = { list(): Promise<string[]>; read(name: string): Promise<string> };
type EditableArticleFiles = ArticleFiles & {
    write(name: string, text: string): Promise<void>;
    remove(name: string): Promise<void>;
};

/** One text record per Article. */
type ProgressRecords = {
    /** Null when there is no record. Rejects when it exists but cannot be read. */
    read(ref: ArticleRef): Promise<string | null>;
    write(ref: ArticleRef, text: string): Promise<void>;
    /** Does nothing when there is no record. */
    remove(ref: ArticleRef): Promise<void>;
};
```

Adapters to build now: `EditableArticleFiles` and `ProgressRecords`, each for Tauri and in memory. Nothing implements only the read-only `ArticleFiles` yet; the first to do so will be the web version. The type exists now so that `createArticleStore` asks for no more than it needs, and an `EditableArticleFiles` can be passed to it.

`createArticleStore(files, progress, random?)` gives an `ArticleStore`. `createEditableArticleStore(files, progress, random?)` gives an `EditableArticleStore`.

### Behaviour

- **`listArticles`**: `completed` is the number of Sentences whose original text is in the record, divided by all Sentences. Texts that match no Sentence are ignored.
- **`markCompleted`**: adds the Sentence's original text to the record, once, and never writes the Article file. Existing texts are kept, including those that match no Sentence.
- **`randomSentence`, `getSentence`**: unchanged. They do not read Progress.
- **`addArticle`**: still throws `invalid` and `duplicate` (same title and origin). Removes any Progress under the new ref before writing the Article.
- **`replaceArticle`**: finds the stored Article with the same title and origin and overwrites it under the same ref. Leaves Progress alone. Throws `invalid` as `addArticle` does, and `stale-ref` when there is no such Article.
- **`deleteArticle`**: removes the Progress, then the Article. If removing the Progress fails, the Article stays. Throws `stale-ref` when the Article is not there.

## 2. The Progress record

```json
{ "version": 1, "completed": ["Als Mittelalter wird in der europäischen Geschichte …"] }
```

- `completed` holds original texts: a Sentence's text and Observed forms joined in order. A function in `src/lib/blanks.ts` builds it.
- A record that is not valid JSON, or not of this shape and version, counts as empty. The next completion overwrites it.
- A rejected `read` propagates: the learner is told, and nothing is written.
- On the desktop the record of `mittelalter.decl` is `progress/mittelalter.json` in AppData, next to `db/`.

## 3. The decl format

`completed` leaves `ArticleSchema`, with its checks (rule 12 of the [choice-exercises spec](../choice-exercises/spec.md)). A file that has the field is accepted and the field is ignored, like any other unknown field. Unknown fields are still kept in the stored file.

## 4. Existing data

There is no migration code in the app. A one-off script, `.scratch/separate-progress/migrate-progress.mjs`, takes the app data directory as its argument and:

1. copies `db/` to a new, dated backup directory beside it, and stops if that fails;
2. for each `.decl` file with a `completed` list, turns the indices into original texts and writes the Progress record, merging with one that exists;
3. then removes `completed` from the Article file, leaving everything else as it was;
4. prints the number of completed Sentences per Article.

Running it twice is harmless. The app must be closed while it runs. On 2026-12-30 the learner's data had 3 Articles with 18 completed Sentences: Lise Meitner 3, Mittelalter 12, Papageien 3.

## 5. Messages and the file picker

Errors and confirmations stay native on the desktop, behind an adapter so that the web version can supply its own:

```ts
type Notices = {
    error(text: string): Promise<void>;
    confirm(text: string): Promise<boolean>;
};
```

The Tauri implementation uses `message` and `confirm` from `@tauri-apps/plugin-dialog`. The file dialog moves out of the Sources page into a `pickDeclFile(): Promise<string | null>` beside the importer; null means the learner cancelled. No file in `src/routes/` imports `@tauri-apps/*`. Pages still import our Tauri modules by name.

## 6. Sources

- Each Article has a delete button. The confirmation names the Article and says that its Progress is deleted too.
- Importing an Article that already exists asks whether to replace it, saying that Progress is kept for unchanged Sentences. Declining changes nothing and shows no error.
- The list refreshes after each change. Failures go to `Notices.error`.
- Buttons are shadcn-svelte components.

`createDeclImporter` owns the import flow, so it is tested without a DOM. It gains a `confirmReplace(article)` dependency, called when `addArticle` throws `duplicate`, and resolves to null when the learner declines.

## Out of scope

- The web version: choosing the platform at build time, the `localStorage` adapter, listing and loading the static Articles, the GitHub Pages base path, and attribution for the texts. Agreed so far: a fixed set of Articles committed to the repo, no importing, and a read-only Sources page with Progress.
- Listing or deleting unreadable Articles. They are still only counted.
- Recording more than completion.

## Issues

1. [Separate Progress from Articles](issues/01-separate-progress.md)
2. [Message adapter and file picker](issues/02-message-adapter.md)
3. [Delete and replace Articles](issues/03-delete-and-replace.md)
