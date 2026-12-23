import { describe, expect, it } from "vitest";
import {
    type Article,
    ArticleStoreError,
    createArticleStore,
    createDeclImporter,
    createMemoryArticleFiles,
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
    createArticleStore(createMemoryArticleFiles(initial), random);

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
        const store = createArticleStore(files);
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

    it("keeps the completed Sentences' indices in the stored file, once each", async () => {
        const files = createMemoryArticleFiles();
        const store = createArticleStore(files);
        const ref = await store.addArticle(article("Drei", 3));
        const stored = async () => JSON.parse(await files.read(ref));
        expect(await stored()).not.toHaveProperty("completed");

        await store.markCompleted({ article: ref, index: 2 });
        expect((await stored()).completed).toEqual([2]);
        await store.markCompleted({ article: ref, index: 2 });
        await store.markCompleted({ article: ref, index: 0 });
        expect((await stored()).completed).toEqual([2, 0]);
    });

    it("keeps fields it does not use when marking a Sentence completed", async () => {
        const files = createMemoryArticleFiles();
        const store = createArticleStore(files);
        const ref = await store.addArticle({ ...article("Extra", 1), rejected: { "too short": 3 } } as Article);
        await store.markCompleted({ article: ref, index: 0 });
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

    it("exposes methods that work unbound", async () => {
        const { addArticle, listArticles } = newStore();
        await addArticle(article("A"));
        expect((await listArticles()).articles).toHaveLength(1);
    });
});

describe("decl importer", () => {
    const importer = (text: string) => {
        const store = newStore();
        return { store, importDeclFile: createDeclImporter(store, async () => text) };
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

    it("refuses importing the same file twice", async () => {
        const { importDeclFile } = importer(JSON.stringify(article("Der Hund")));
        await importDeclFile("/somewhere/hund.decl");
        expect(await kindOf(importDeclFile("/elsewhere/copy.decl"))).toBe("duplicate");
    });
});
