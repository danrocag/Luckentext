import { describe, expect, it } from "vitest";
import {
    type Article,
    ArticleStoreError,
    createDeclImporter,
    createEditableArticleStore,
    createMemoryArticleFiles,
    createMemoryProgressRecords,
} from "$lib/articles";
import type { Blank } from "$lib/blanks";

const blank = (): Blank => ({
    observed: "dem",
    lemma: "der",
    candidates: ["dem", "den"],
    correct: { dem: "standard" },
    explanation: [],
});

const article = (title: string, sentences = 2, origin = "Quelle"): Article => ({
    format_version: 1,
    title,
    origin,
    sentences: Array.from({ length: sentences }, (_, i) => [`Satz${i} mit `, blank()]),
});

const newStore = (initial: Record<string, string> = {}, random?: () => number) =>
    createEditableArticleStore(createMemoryArticleFiles(initial), createMemoryProgressRecords(), random);

/** Resolves to the error's kind, so a wrong error class fails the test. */
const kindOf = (promise: Promise<unknown>) =>
    promise.then(
        () => "resolved",
        (e: unknown) => (e instanceof ArticleStoreError ? e.kind : e),
    );

describe("Article store", () => {
    it("lists nothing on first run", async () => {
        expect(await newStore().listArticles()).toEqual({ articles: [], unreadable: 0 });
    });

    it("has no random Sentence when empty", async () => {
        expect(await newStore().randomSentence()).toBeNull();
    });

    it("ignores stray files", async () => {
        const store = newStore({ ".DS_Store": "junk", "notes.txt": JSON.stringify(article("A")) });
        expect(await store.listArticles()).toEqual({ articles: [], unreadable: 0 });
        expect(await store.randomSentence()).toBeNull();
    });

    it("counts malformed files as unreadable and never picks them", async () => {
        const store = newStore({
            "broken.decl": "{",
            "empty.decl": JSON.stringify(article("Leer", 0)),
            "good.decl": JSON.stringify(article("Gut", 1)),
        });
        const { articles, unreadable } = await store.listArticles();
        expect(unreadable).toBe(2);
        expect(articles.map((a) => a.title)).toEqual(["Gut"]);

        for (const r of [0, 0.34, 0.5, 0.67, 0.999]) {
            const picked = await newStore(
                {
                    "broken.decl": "{",
                    "empty.decl": JSON.stringify(article("Leer", 0)),
                    "good.decl": JSON.stringify(article("Gut", 1)),
                },
                () => r,
            ).randomSentence();
            expect(picked).toEqual({ article: articles[0].ref, index: 0 });
        }
    });

    it("has no random Sentence when every file is unreadable", async () => {
        expect(await newStore({ "broken.decl": "{" }).randomSentence()).toBeNull();
    });

    it("lists and reads an added Article", async () => {
        const store = newStore();
        const ref = await store.addArticle(article("Der Hund"));
        expect(await store.listArticles()).toEqual({
            articles: [{ ref, title: "Der Hund", origin: "Quelle", completed: 0 }],
            unreadable: 0,
        });
        expect(await store.getSentence({ article: ref, index: 1 })).toEqual(["Satz1 mit ", blank()]);
    });

    it("keeps the name of a file already on disk as its ref", async () => {
        const store = newStore({ "Mein Artikel.decl": JSON.stringify(article("Titel", 1)) });
        const { articles } = await store.listArticles();
        expect(await store.getSentence({ article: articles[0].ref, index: 0 })).toHaveLength(2);
        await store.markCompleted({ article: articles[0].ref, index: 0 });
        expect((await store.listArticles()).articles[0].completed).toBe(1);
    });

    it("refuses a duplicate and keeps the existing Article's progress", async () => {
        const store = newStore();
        const ref = await store.addArticle(article("Der Hund"));
        await store.markCompleted({ article: ref, index: 0 });

        expect(await kindOf(store.addArticle(article("Der Hund")))).toBe("duplicate");

        const { articles } = await store.listArticles();
        expect(articles).toEqual([{ ref, title: "Der Hund", origin: "Quelle", completed: 0.5 }]);
    });

    it("keeps both Articles when titles match but origins differ", async () => {
        const store = newStore();
        const first = await store.addArticle(article("Der Hund", 2, "Zeitung"));
        await store.markCompleted({ article: first, index: 0 });
        const second = await store.addArticle(article("Der Hund", 1, "Buch"));

        expect(second).not.toBe(first);
        const { articles } = await store.listArticles();
        expect(articles).toHaveLength(2);
        expect(articles.find((a) => a.ref === first)?.completed).toBe(0.5);
        expect(articles.find((a) => a.ref === second)?.completed).toBe(0);
    });

    it("never overwrites an unreadable file when adding", async () => {
        const files = createMemoryArticleFiles({ "der-hund.decl": "{" });
        const store = createEditableArticleStore(files, createMemoryProgressRecords());
        const ref = await store.addArticle(article("Der Hund"));
        expect(await files.read("der-hund.decl")).toBe("{");
        expect(await store.listArticles()).toMatchObject({
            articles: [{ ref }],
            unreadable: 1,
        });
    });

    it("adds Articles whose titles have no usable characters", async () => {
        const store = newStore();
        const first = await store.addArticle(article("???", 1, "A"));
        const second = await store.addArticle(article("!!!", 1, "B"));
        expect(second).not.toBe(first);
        expect((await store.listArticles()).articles).toHaveLength(2);
    });

    it("refuses an Article with no Sentences", async () => {
        const store = newStore();
        expect(await kindOf(store.addArticle(article("Leer", 0)))).toBe("invalid");
        await expect(store.addArticle(article("Leer", 0))).rejects.toThrow(
            "This article cannot be used for practice: the article has no sentences.",
        );
        expect(await store.listArticles()).toEqual({ articles: [], unreadable: 0 });
    });

    it("counts an old prefix-format file as unreadable", async () => {
        const old = { title: "Alt", origin: "Q", content: [{ sentence: ["Mit", { full: "dem", prefix: "de" }] }] };
        const store = newStore({ "alt.decl": JSON.stringify(old) });
        expect(await store.listArticles()).toEqual({ articles: [], unreadable: 1 });
        expect(await store.randomSentence()).toBeNull();
    });

    it("reports the completion ratio after markCompleted", async () => {
        const store = newStore();
        const ref = await store.addArticle(article("Vier", 4));
        await store.markCompleted({ article: ref, index: 2 });
        expect((await store.listArticles()).articles[0].completed).toBe(0.25);
        await store.markCompleted({ article: ref, index: 2 });
        await store.markCompleted({ article: ref, index: 0 });
        expect((await store.listArticles()).articles[0].completed).toBe(0.5);
    });

    it("records each completed Sentence's text once and leaves the Article file as it was", async () => {
        const text = JSON.stringify(article("Drei", 3), null, 2);
        const files = createMemoryArticleFiles({ "drei.decl": text });
        const progress = createMemoryProgressRecords();
        const store = createEditableArticleStore(files, progress);

        await store.markCompleted({ article: "drei.decl", index: 2 });
        await store.markCompleted({ article: "drei.decl", index: 2 });
        await store.markCompleted({ article: "drei.decl", index: 0 });

        expect(await files.read("drei.decl")).toBe(text);
        expect(await progress.read("drei.decl")).toBe('{"version":1,"completed":["Satz2 mit dem","Satz0 mit dem"]}');
    });

    it.each([
        ["is not JSON", "{"],
        ["is JSON of another shape", '["Satz0 mit dem"]'],
        ["holds something other than texts", '{"version":1,"completed":[0]}'],
        ["is of another version", '{"version":2,"completed":["Satz0 mit dem"]}'],
    ])("counts a record that %s as empty, and overwrites it at the next completion", async (_name, record) => {
        const progress = createMemoryProgressRecords({ "zwei.decl": record });
        const store = createEditableArticleStore(
            createMemoryArticleFiles({ "zwei.decl": JSON.stringify(article("Zwei", 2)) }),
            progress,
        );
        expect((await store.listArticles()).articles[0].completed).toBe(0);

        await store.markCompleted({ article: "zwei.decl", index: 1 });

        expect(await progress.read("zwei.decl")).toBe('{"version":1,"completed":["Satz1 mit dem"]}');
    });

    /** An Article file whose Sentences read "<word> dem", in the given order. */
    const worded = (...words: string[]) =>
        JSON.stringify({ ...article("Wörter"), sentences: words.map((word) => [`${word} `, blank()]) });

    it.each([
        ["moved", ["Neu", "Drei", "Zwei", "Eins"], 0.5],
        ["changed", ["Eins", "Zwei!", "Drei", "Vier"], 0.25],
        ["disappeared", ["Zwei", "Drei"], 0.5],
    ])("gives the fraction of the Sentences there are now when some have %s", async (_name, words, fraction) => {
        const progress = createMemoryProgressRecords();
        const before = createEditableArticleStore(
            createMemoryArticleFiles({ "w.decl": worded("Eins", "Zwei", "Drei", "Vier") }),
            progress,
        );
        await before.markCompleted({ article: "w.decl", index: 0 });
        await before.markCompleted({ article: "w.decl", index: 1 });

        const after = createEditableArticleStore(createMemoryArticleFiles({ "w.decl": worded(...words) }), progress);

        expect((await after.listArticles()).articles[0].completed).toBe(fraction);
    });

    it("keeps texts that match no Sentence", async () => {
        const progress = createMemoryProgressRecords({ "w.decl": '{"version":1,"completed":["Weg dem"]}' });
        const store = createEditableArticleStore(createMemoryArticleFiles({ "w.decl": worded("Eins") }), progress);
        expect((await store.listArticles()).articles[0].completed).toBe(0);

        await store.markCompleted({ article: "w.decl", index: 0 });

        expect(await progress.read("w.decl")).toBe('{"version":1,"completed":["Weg dem","Eins dem"]}');
    });

    it("completes Sentences with the same text together", async () => {
        const progress = createMemoryProgressRecords();
        const store = createEditableArticleStore(
            createMemoryArticleFiles({ "w.decl": worded("Eins", "Zwei", "Eins", "Drei") }),
            progress,
        );
        await store.markCompleted({ article: "w.decl", index: 0 });
        await store.markCompleted({ article: "w.decl", index: 2 });

        expect((await store.listArticles()).articles[0].completed).toBe(0.5);
        expect(await progress.read("w.decl")).toBe('{"version":1,"completed":["Eins dem"]}');
    });

    it("shows no Progress from a completed field in the Article file", async () => {
        const text = JSON.stringify({ ...article("Alt"), completed: [0, 1] });
        const store = newStore({ "alt.decl": text });
        expect((await store.listArticles()).articles[0].completed).toBe(0);
    });

    /** A store over one Article whose Progress cannot be read, and the writes made to it. */
    const unreadableProgress = () => {
        const writes: string[] = [];
        const progress = createMemoryProgressRecords();
        const store = createEditableArticleStore(createMemoryArticleFiles({ "w.decl": worded("Eins") }), {
            ...progress,
            read: async () => {
                throw new Error("disk failure");
            },
            write: async (_ref, text) => {
                writes.push(text);
            },
        });
        return { store, writes };
    };

    it("rejects, and writes nothing, when Progress cannot be read", async () => {
        const { store, writes } = unreadableProgress();
        await expect(store.listArticles()).rejects.toThrow("disk failure");
        await expect(store.markCompleted({ article: "w.decl", index: 0 })).rejects.toThrow("disk failure");
        expect(writes).toEqual([]);
    });

    it("reads Sentences without reading Progress", async () => {
        const { store } = unreadableProgress();
        expect(await store.randomSentence()).toEqual({ article: "w.decl", index: 0 });
        expect(await store.getSentence({ article: "w.decl", index: 0 })).toEqual(["Eins ", blank()]);
    });

    it("does not pass leftover Progress on to a new Article", async () => {
        const progress = createMemoryProgressRecords({ "zwei.decl": '{"version":1,"completed":["Satz0 mit dem"]}' });
        const store = createEditableArticleStore(createMemoryArticleFiles(), progress);

        expect(await store.addArticle(article("Zwei"))).toBe("zwei.decl");

        expect((await store.listArticles()).articles[0].completed).toBe(0);
        expect(await progress.read("zwei.decl")).toBeNull();
    });

    it("adds no Article when leftover Progress cannot be removed", async () => {
        const files = createMemoryArticleFiles();
        const store = createEditableArticleStore(files, {
            ...createMemoryProgressRecords(),
            remove: async () => {
                throw new Error("disk failure");
            },
        });

        await expect(store.addArticle(article("Zwei"))).rejects.toThrow("disk failure");

        expect(await files.list()).toEqual([]);
    });

    it("keeps fields it does not use in the stored file", async () => {
        const files = createMemoryArticleFiles();
        const store = createEditableArticleStore(files, createMemoryProgressRecords());
        const ref = await store.addArticle({ ...article("Extra", 1), rejected: { "too short": 3 } } as Article);
        expect(JSON.parse(await files.read(ref)).rejected).toEqual({ "too short": 3 });
    });

    it("throws stale-ref for an unknown Article or an index out of range", async () => {
        const store = newStore({ "broken.decl": "{", "notes.txt": JSON.stringify(article("A")) });
        const ref = await store.addArticle(article("Zwei", 2));
        const stale = [
            { article: "gone.decl", index: 0 },
            { article: "broken.decl", index: 0 },
            { article: "notes.txt", index: 0 },
            { article: ref, index: 2 },
            { article: ref, index: -1 },
            { article: ref, index: 0.5 },
        ];
        for (const sentenceRef of stale) {
            expect(await kindOf(store.getSentence(sentenceRef))).toBe("stale-ref");
            expect(await kindOf(store.markCompleted(sentenceRef))).toBe("stale-ref");
        }
        expect((await store.listArticles()).articles[0].completed).toBe(0);
    });

    it("picks deterministically with an injected random", async () => {
        const rolls = [0.99, 0.5, 0, 0.99, 0, 0];
        const store = newStore({}, () => rolls.shift()!);
        const a = await store.addArticle(article("A", 3));
        const b = await store.addArticle(article("B", 4));

        // Articles are ordered by ref; each pick rolls for the Article, then the Sentence.
        expect(await store.randomSentence()).toEqual({ article: b, index: 2 });
        expect(await store.randomSentence()).toEqual({ article: a, index: 2 });
        expect(await store.randomSentence()).toEqual({ article: a, index: 0 });
    });

    it("still picks completed Sentences", async () => {
        const store = newStore({}, () => 0);
        const ref = await store.addArticle(article("A", 1));
        await store.markCompleted({ article: ref, index: 0 });
        expect(await store.randomSentence()).toEqual({ article: ref, index: 0 });
    });

    it("deletes an Article with its Progress, so importing it again starts at 0", async () => {
        const files = createMemoryArticleFiles();
        const progress = createMemoryProgressRecords();
        const store = createEditableArticleStore(files, progress);
        const ref = await store.addArticle(article("Zwei"));
        await store.markCompleted({ article: ref, index: 0 });

        await store.deleteArticle(ref);

        expect(await store.listArticles()).toEqual({ articles: [], unreadable: 0 });
        expect(await files.list()).toEqual([]);
        expect(await progress.read(ref)).toBeNull();

        await store.addArticle(article("Zwei"));
        expect((await store.listArticles()).articles[0].completed).toBe(0);
    });

    it("keeps the Article when its Progress cannot be removed", async () => {
        const text = JSON.stringify(article("Zwei"));
        const files = createMemoryArticleFiles({ "zwei.decl": text });
        const store = createEditableArticleStore(files, {
            ...createMemoryProgressRecords(),
            remove: async () => {
                throw new Error("disk failure");
            },
        });

        await expect(store.deleteArticle("zwei.decl")).rejects.toThrow("disk failure");

        expect(await files.read("zwei.decl")).toBe(text);
    });

    it("leaves other Articles and their Progress alone when deleting", async () => {
        const store = newStore();
        const gone = await store.addArticle(article("Der Hund", 2, "Zeitung"));
        const kept = await store.addArticle(article("Der Hund", 2, "Buch"));
        await store.markCompleted({ article: gone, index: 0 });
        await store.markCompleted({ article: kept, index: 1 });

        await store.deleteArticle(gone);

        expect((await store.listArticles()).articles).toEqual([
            { ref: kept, title: "Der Hund", origin: "Buch", completed: 0.5 },
        ]);
    });

    it("throws stale-ref when deleting what is not an Article, and removes nothing", async () => {
        const files = createMemoryArticleFiles({ "notes.txt": "junk" });
        const store = createEditableArticleStore(files, createMemoryProgressRecords());

        expect(await kindOf(store.deleteArticle("gone.decl"))).toBe("stale-ref");
        expect(await kindOf(store.deleteArticle("notes.txt"))).toBe("stale-ref");
        await expect(store.deleteArticle("gone.decl")).rejects.toThrow("This article is no longer available.");

        expect(await files.read("notes.txt")).toBe("junk");
    });

    it("replaces an Article under the same ref, keeping the Progress of unchanged Sentences", async () => {
        const wordedArticle = (...words: string[]): Article => JSON.parse(worded(...words));
        const store = newStore();
        const ref = await store.addArticle(wordedArticle("Eins", "Zwei"));
        await store.markCompleted({ article: ref, index: 0 });
        await store.markCompleted({ article: ref, index: 1 });

        expect(await store.replaceArticle(wordedArticle("Neu", "Eins", "Zwei!", "Vier"))).toBe(ref);

        expect((await store.listArticles()).articles).toEqual([
            { ref, title: "Wörter", origin: "Quelle", completed: 0.25 },
        ]);
        expect(await store.getSentence({ article: ref, index: 0 })).toEqual(["Neu ", blank()]);
    });

    it("throws stale-ref when there is no Article to replace, and adds none", async () => {
        const text = JSON.stringify(article("Der Hund", 2, "Zeitung"));
        const files = createMemoryArticleFiles({ "der-hund.decl": text });
        const store = createEditableArticleStore(files, createMemoryProgressRecords());

        expect(await kindOf(store.replaceArticle(article("Der Hund", 1, "Buch")))).toBe("stale-ref");

        expect(await files.list()).toEqual(["der-hund.decl"]);
        expect(await files.read("der-hund.decl")).toBe(text);
    });

    it("refuses to replace an Article with an invalid one", async () => {
        const text = JSON.stringify(article("Zwei"));
        const files = createMemoryArticleFiles({ "zwei.decl": text });
        const store = createEditableArticleStore(files, createMemoryProgressRecords());

        expect(await kindOf(store.replaceArticle(article("Zwei", 0)))).toBe("invalid");
        await expect(store.replaceArticle(article("Zwei", 0))).rejects.toThrow(
            "This article cannot be used for practice: the article has no sentences.",
        );

        expect(await files.read("zwei.decl")).toBe(text);
    });

    it("exposes methods that work unbound", async () => {
        const { addArticle, listArticles } = newStore();
        await addArticle(article("A"));
        expect((await listArticles()).articles).toHaveLength(1);
    });
});

describe("decl importer", () => {
    /** `replace` is the learner's answer; `asked` collects what they were asked about. */
    const importer = (text: string, replace = false) => {
        const files = createMemoryArticleFiles();
        const store = createEditableArticleStore(files, createMemoryProgressRecords());
        const asked: Article[] = [];
        const importDeclFile = createDeclImporter(store, async () => text, async (article) => {
            asked.push(article);
            return replace;
        });
        return { files, store, asked, importDeclFile };
    };

    it("adds the Article in a decl file", async () => {
        const { store, importDeclFile } = importer(JSON.stringify(article("Der Hund")));
        const ref = await importDeclFile("/somewhere/hund.decl");
        expect((await store.listArticles()).articles).toMatchObject([{ ref, title: "Der Hund" }]);
    });

    it("says which Sentence of an invalid Article is wrong", async () => {
        const text = JSON.stringify({ ...article("Der Hund"), sentences: [["Der ", blank()], ["Der Hund."]] });
        const { importDeclFile } = importer(text);
        await expect(importDeclFile("/somewhere/hund.decl")).rejects.toThrow(
            "This file is not a valid article: Sentence 2: it has no Blank.",
        );
    });

    it("refuses an old prefix-format file", async () => {
        const old = { title: "Alt", origin: "Q", content: [{ sentence: ["Mit", { full: "dem", prefix: "de" }] }] };
        const { importDeclFile } = importer(JSON.stringify(old));
        await expect(importDeclFile("/somewhere/alt.decl")).rejects.toThrow(
            "This file is not a valid article: this file is in an old format and must be regenerated with the Declension Analyzer.",
        );
    });

    it("throws invalid for a file that does not parse", async () => {
        const { store, importDeclFile } = importer("{");
        expect(await kindOf(importDeclFile("/somewhere/kaputt.decl"))).toBe("invalid");
        expect((await store.listArticles()).articles).toEqual([]);
    });

    it("changes nothing when the learner declines to replace", async () => {
        const { files, store, importDeclFile } = importer(JSON.stringify(article("Der Hund", 3)));
        const ref = await store.addArticle(article("Der Hund", 1));
        const before = await files.read(ref);

        expect(await importDeclFile("/elsewhere/copy.decl")).toBeNull();

        expect(await files.read(ref)).toBe(before);
    });

    it("replaces an Article imported before when the learner agrees", async () => {
        const { files, store, asked, importDeclFile } = importer(JSON.stringify(article("Der Hund", 3)), true);
        const ref = await store.addArticle(article("Der Hund", 1));

        expect(await importDeclFile("/somewhere/hund.decl")).toBe(ref);

        expect(asked.map((a) => a.title)).toEqual(["Der Hund"]);
        expect(await files.list()).toEqual(["der-hund.decl"]);
        expect(JSON.parse(await files.read(ref)).sentences).toHaveLength(3);
    });

    it("does not ask about a new Article or an invalid file", async () => {
        const fresh = importer(JSON.stringify(article("Der Hund")));
        await fresh.importDeclFile("/somewhere/hund.decl");
        expect(fresh.asked).toEqual([]);

        const invalid = importer(JSON.stringify(article("Leer", 0)));
        expect(await kindOf(invalid.importDeclFile("/somewhere/leer.decl"))).toBe("invalid");
        expect(invalid.asked).toEqual([]);
    });
});
