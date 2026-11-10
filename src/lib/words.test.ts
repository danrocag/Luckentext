import { describe, expect, it } from "vitest";
import { isCorrectAnswer, isHole, isWord, type Hole } from "$lib/words";

describe("isHole", () => {
    it.each([
        ["an ending to complete", { full: "dem", prefix: "d" }],
        ["an empty prefix", { full: "Haus", prefix: "" }],
        ["a zero ending", { full: "ein", prefix: "ein" }],
    ])("accepts %s", (_name, value) => {
        expect(isHole(value)).toBe(true);
    });

    it.each([
        ["null", null],
        ["a string", "dem"],
        ["a missing prefix", { full: "dem" }],
        ["a missing full", { prefix: "d" }],
        ["a non-string full", { full: 1, prefix: "" }],
        ["a full that does not start with the prefix", { full: "dem", prefix: "da" }],
    ])("rejects %s", (_name, value) => {
        expect(isHole(value)).toBe(false);
    });
});

describe("isWord", () => {
    it("accepts plain text and valid Holes", () => {
        expect(isWord("Haus")).toBe(true);
        expect(isWord({ full: "dem", prefix: "de" })).toBe(true);
    });

    it("rejects invalid Holes and other values", () => {
        expect(isWord({ full: "dem", prefix: "da" })).toBe(false);
        expect(isWord(1)).toBe(false);
    });
});

describe("isCorrectAnswer with a zero ending", () => {
    const ein: Hole = { full: "ein", prefix: "ein" };

    it("accepts an empty answer", () => {
        expect(isCorrectAnswer(ein, "")).toBe(true);
    });

    it("rejects an added ending", () => {
        expect(isCorrectAnswer(ein, "en")).toBe(false);
    });
});

describe("isCorrectAnswer", () => {
    const dem: Hole = { full: "dem", prefix: "d" };
    const haus: Hole = { full: "Haus", prefix: "" };

    it.each([
        ["the exact remainder", dem, "em"],
        ["a different case", dem, "EM"],
        ["surrounding whitespace", dem, "  em "],
        ["a lowercase noun for a capitalised full", haus, "haus"],
        ["a capitalised noun", haus, "Haus"],
    ])("accepts %s", (_name, hole, answer) => {
        expect(isCorrectAnswer(hole, answer)).toBe(true);
    });

    it.each([
        ["a wrong ending", dem, "n"],
        ["an empty answer", dem, ""],
        ["a whitespace-only answer", dem, "   "],
        ["the whole word instead of the remainder", dem, "dem"],
    ])("rejects %s", (_name, hole, answer) => {
        expect(isCorrectAnswer(hole, answer)).toBe(false);
    });
});
