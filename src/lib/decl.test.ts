import { describe, expect, it } from "vitest";
import { parseDecl } from "$lib/decl";

const article = (sentence: unknown[], extra: object = {}) =>
    JSON.stringify({
        title: "Titel",
        origin: "Quelle",
        content: [{ sentence, ...extra }],
    });

describe("parseDecl", () => {
    it("parses a valid Article", () => {
        const parsed = parseDecl(
            article(["Mit", { full: "dem", prefix: "de" }], { completed: true }),
        );
        expect(parsed).toEqual({
            ok: true,
            article: {
                title: "Titel",
                origin: "Quelle",
                content: [
                    {
                        sentence: ["Mit", { full: "dem", prefix: "de" }],
                        completed: true,
                    },
                ],
            },
        });
    });

    it.each([
        ["invalid JSON", "{"],
        ["a non-object", "1"],
        ["a missing title", JSON.stringify({ origin: "Quelle", content: [] })],
        ["a non-array content", JSON.stringify({ title: "T", origin: "Q", content: 1 })],
        ["a non-boolean completed", article(["Mit"], { completed: "yes" })],
        ["a Hole whose full does not start with its prefix", article([{ full: "dem", prefix: "da" }])],
    ])("rejects %s", (_name, input) => {
        expect(parseDecl(input).ok).toBe(false);
    });

    it("keeps an Article containing a zero-ending Hole", () => {
        const hole = { full: "ein", prefix: "ein" };
        const parsed = parseDecl(article([hole]));
        expect(parsed.ok && parsed.article.content[0].sentence).toEqual([hole]);
    });

    describe("the reason an Article is invalid", () => {
        const sentences = (...content: unknown[]) => JSON.stringify({ title: "T", origin: "Q", content });

        it.each([
            ["invalid JSON", "{", "the file is not valid JSON"],
            [
                "a bad prefix",
                sentences(
                    { sentence: ["Guten", "Morgen"] },
                    { sentence: ["Ich"] },
                    { sentence: ["Ich", "gehe", "mit", "meinem", { full: "dem", prefix: "da" }] },
                ),
                "Sentence 3, word 5: the full word must start with its prefix",
            ],
            ["an empty content", sentences(), "the article has no sentences"],
            ["a missing content", JSON.stringify({ title: "T", origin: "Q" }), "the article has no list of sentences"],
            ["a Sentence that is not an object", sentences({ sentence: ["Hallo"] }, 5), "Sentence 2: it has no list of words"],
            ["a Sentence without words", sentences({}), "Sentence 1: it has no list of words"],
            ["a missing title", JSON.stringify({ origin: "Q", content: [{ sentence: ["Hallo"] }] }), "title: it is missing or is not text"],
            ["a non-string origin", JSON.stringify({ title: "T", origin: 3, content: [{ sentence: ["Hallo"] }] }), "origin: it is missing or is not text"],
            [
                "a non-boolean completed",
                sentences({ sentence: ["Hallo"] }, { sentence: ["Hallo"], completed: "yes" }),
                "Sentence 2: completed must be true or false",
            ],
            [
                "a word that is neither text nor a Hole",
                sentences({ sentence: ["Hallo", 7] }),
                "Sentence 1, word 2: a word must be text or a hole with a full word and a prefix",
            ],
            [
                "a Hole without a prefix",
                sentences({ sentence: [{ full: "dem" }] }),
                "Sentence 1, word 1: a word must be text or a hole with a full word and a prefix",
            ],
        ])("names %s", (_name, input, reason) => {
            expect(parseDecl(input)).toEqual({ ok: false, reason });
        });

        it("reports only the first problem", () => {
            const parsed = parseDecl(JSON.stringify({ origin: 1, content: [] }));
            expect(parsed).toEqual({ ok: false, reason: "title: it is missing or is not text" });
        });

        it("falls back to a general message for a file that is not an Article at all", () => {
            const parsed = parseDecl("1");
            expect(parsed.ok).toBe(false);
            expect(!parsed.ok && parsed.reason).not.toBe("");
        });
    });
});
