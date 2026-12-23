import { describe, expect, it } from "vitest";
import { parseDecl } from "$lib/decl";
import sample from "./sample-mittelalter.json?raw";

const blank = (overrides: object = {}) => ({
    observed: "dem",
    lemma: "der",
    candidates: ["dem", "den"],
    correct: { dem: "standard" },
    explanation: ["„mit“ regiert den Dativ."],
    ...overrides,
});

/** A valid Article whose fields are replaced by `fields`. */
const article = (fields: object = {}) => ({
    format_version: 1,
    title: "Titel",
    origin: "Quelle",
    sentences: [["Mit ", blank(), " Hund."]],
    ...fields,
});

const decl = (fields: object = {}) => JSON.stringify(article(fields));

/** An Article whose second Sentence holds `pieces`. */
const second = (...pieces: unknown[]) => decl({ sentences: [["Mit ", blank()], pieces] });

describe("parseDecl", () => {
    it("parses a valid Article", () => {
        expect(parseDecl(decl())).toEqual({ ok: true, article: article() });
    });

    it("parses the Declension Analyzer's sample", () => {
        const parsed = parseDecl(sample);
        expect(parsed.ok && parsed.article.title).toBe("Mittelalter");
    });

    it("keeps fields it does not use", () => {
        const extra = {
            rejected: { "too short": 150 },
            sentences: [["Mit ", blank({ role: "Artikelwort", topics: ["kasus"] }), "."]],
            future: true,
        };
        expect(parseDecl(decl(extra))).toEqual({ ok: true, article: article(extra) });
    });

    it("accepts an empty explanation, a marked form and a completed list", () => {
        const fields = {
            sentences: [
                ["Wegen ", blank({ observed: "dem", correct: { des: "standard", dem: "marked" }, candidates: ["des", "dem"], explanation: [] })],
                [blank()],
            ],
            completed: [1, 0],
        };
        expect(parseDecl(decl(fields)).ok).toBe(true);
    });

    describe("the reason an Article is invalid", () => {
        it.each([
            ["invalid JSON", "{", "the file is not valid JSON"],
            [
                "an old prefix-format file",
                JSON.stringify({ title: "T", origin: "Q", content: [{ sentence: ["Mit", { full: "dem", prefix: "de" }] }] }),
                "this file is in an old format and must be regenerated with the Declension Analyzer",
            ],
            ["another format version", decl({ format_version: 2 }), "format_version: only version 1 is supported"],
            ["a missing title", decl({ title: undefined }), "title: it is missing or is not text"],
            ["a non-text origin", decl({ origin: 3 }), "origin: it is missing or is not text"],
            ["missing sentences", decl({ sentences: undefined }), "the article has no list of sentences"],
            ["sentences that are not a list", decl({ sentences: {} }), "the article has no list of sentences"],
            ["no sentences", decl({ sentences: [] }), "the article has no sentences"],
            ["a Sentence that is not a list", decl({ sentences: [[blank()], "Hallo"] }), "Sentence 2: it is not a list of text and Blanks"],
            ["a piece that is neither text nor a Blank", second("Mit ", blank(), 7), "Sentence 2: piece 3 is neither text nor a Blank"],
            ["a null piece", second(null), "Sentence 2: piece 1 is neither text nor a Blank"],
            ["a Sentence with no Blank", second("Guten Morgen."), "Sentence 2: it has no Blank"],
            ["a non-text observed form", second(blank(), " und ", blank({ observed: 1 })), "Sentence 2, Blank 2: its observed form is missing or is not text"],
            ["candidates that are not text", second(blank({ candidates: ["dem", 2] })), "Sentence 2, Blank 1: its candidate forms are missing or are not a list of text"],
            ["correct that is not a map", second(blank({ correct: ["dem"] })), "Sentence 2, Blank 1: its correct forms are missing or are not a map from forms to Verdicts"],
            ["an explanation that is not a list", second(blank({ explanation: "Dativ" })), "Sentence 2, Blank 1: its explanation is missing or is not a list of text"],
            ["fewer than two candidates", second(blank({ candidates: ["dem"] })), "Sentence 2, Blank 1: it has fewer than two candidate forms"],
            ["repeated candidates", second(blank({ candidates: ["dem", "den", "dem"] })), 'Sentence 2, Blank 1: the candidate form "dem" appears twice'],
            ["a correct form that is not a candidate", second(blank({ correct: { dem: "standard", des: "marked" } })), 'Sentence 2, Blank 1: the correct form "des" is not a candidate form'],
            ["an observed form that is not correct", second(blank({ observed: "den" })), 'Sentence 2, Blank 1: the observed form "den" is not a correct form'],
            ["a missing lemma", second(blank({ lemma: undefined })), "Sentence 2, Blank 1: its lemma is missing or is not text"],
            ["a non-text lemma", second(blank(), blank({ lemma: ["der"] })), "Sentence 2, Blank 2: its lemma is missing or is not text"],
            ["an unknown Verdict", second(blank({ correct: { dem: "ok" } })), 'Sentence 2, Blank 1: a Verdict must be "standard" or "marked"'],
            ["completed that is not a list", decl({ completed: true }), "completed: it is not a list of sentence numbers"],
            ["a completed index out of range", decl({ completed: [1] }), "completed: it is not a list of sentence numbers"],
            ["a completed index that is not an integer", decl({ completed: [0.5] }), "completed: it is not a list of sentence numbers"],
            ["a repeated completed index", decl({ sentences: [[blank()], [blank()]], completed: [0, 0] }), "completed: sentence 1 is listed twice"],
        ])("names %s", (_name, input, reason) => {
            expect(parseDecl(input)).toEqual({ ok: false, reason });
        });

        it("counts Blanks, not pieces", () => {
            const parsed = parseDecl(second("Mit ", blank(), " und ", blank(), " ohne ", blank({ candidates: ["dem"] })));
            expect(parsed).toEqual({ ok: false, reason: "Sentence 2, Blank 3: it has fewer than two candidate forms" });
        });

        it("reports only the first problem", () => {
            expect(parseDecl(decl({ title: 1, origin: 2 }))).toEqual({ ok: false, reason: "title: it is missing or is not text" });
        });

        it("falls back to a general message for a file that is not an Article at all", () => {
            const parsed = parseDecl("1");
            expect(parsed.ok).toBe(false);
            expect(!parsed.ok && parsed.reason).not.toBe("");
        });
    });
});
