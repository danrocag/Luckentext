import { describe, expect, it } from "vitest";
import { type Blank, blankWidth, gradeOf, originalText, typeAheadMatches } from "$lib/blanks";

const blank = (observed: string, correct: Blank["correct"], candidates: string[]): Blank => ({
    observed,
    correct,
    lemma: "der",
    candidates,
    explanation: [],
});

/** A Blank with a marked form besides its standard one. */
const WEGEN = blank("des Wetters", { "des Wetters": "standard", "dem Wetter": "marked" }, [
    "des Wetters",
    "dem Wetter",
    "das Wetter",
]);

describe("gradeOf", () => {
    it.each([
        ["a standard form", "des Wetters", "standard"],
        ["a marked form", "dem Wetter", "marked"],
        ["a Distractor", "das Wetter", "wrong"],
        ["no choice", null, "wrong"],
        ["a form that is not a Candidate", "der Wetter", "wrong"],
        ["a name inherited by every object", "constructor", "wrong"],
    ] as const)("grades %s", (_name, form, verdict) => {
        expect(gradeOf(WEGEN, form)).toBe(verdict);
    });
});

describe("typeAheadMatches", () => {
    const ADJ = blank("europäischen", { europäischen: "standard" }, [
        "europäischer",
        "europäische",
        "europäisches",
        "europäischen",
        "europäischem",
    ]);
    const ART = blank("dem", { dem: "standard" }, ["der", "die", "das", "den", "dem", "des"]);

    it("matches every Candidate form for no typed letters", () => {
        expect(typeAheadMatches(ART, "")).toEqual(ART.candidates);
    });

    it("matches forms that start with the typed letters", () => {
        expect(typeAheadMatches(ART, "di")).toEqual(["die"]);
    });

    it("matches forms that end with the typed letters", () => {
        expect(typeAheadMatches(ADJ, "en")).toEqual(["europäischen"]);
        expect(typeAheadMatches(ADJ, "m")).toEqual(["europäischem"]);
    });

    it("keeps file order across start and end matches", () => {
        // "e" ends "die" and starts nothing, "d" starts every article
        expect(typeAheadMatches(ADJ, "e")).toEqual(ADJ.candidates);
        expect(typeAheadMatches(ART, "e")).toEqual(["die"]);
        expect(typeAheadMatches(ART, "s")).toEqual(["das", "des"]);
    });

    it("ignores case", () => {
        expect(typeAheadMatches(ART, "DE")).toEqual(["der", "den", "dem", "des"]);
        const noun = blank("Herzen", { Herzen: "standard" }, ["Herz", "Herzen", "Herzens"]);
        expect(typeAheadMatches(noun, "h")).toEqual(noun.candidates);
        expect(typeAheadMatches(noun, "NS")).toEqual(["Herzens"]);
    });

    it("matches nothing when no form starts or ends with the typed letters", () => {
        expect(typeAheadMatches(ART, "x")).toEqual([]);
        expect(typeAheadMatches(ART, "ie")).toEqual(["die"]);
        expect(typeAheadMatches(ART, "iex")).toEqual([]);
    });
});

describe("blankWidth", () => {
    const ART = { ...blank("dem", { dem: "standard" }, ["der", "dem", "dieses"]), lemma: "dieser" };

    it("fits the longest Candidate form", () => {
        expect(blankWidth({ ...ART, lemma: "der" })).toBe(6);
    });

    it("fits a Lemma longer than every Candidate form", () => {
        expect(blankWidth({ ...ART, candidates: ["dem", "den"], lemma: "römisch-deutsch" })).toBe(15);
    });

    it("counts a Lemma of the same length once", () => {
        expect(blankWidth(ART)).toBe(6);
    });
});

describe("originalText", () => {
    const DEM = blank("dem", { dem: "standard" }, ["dem", "den"]);
    const DES = blank("des Wetters", { "des Wetters": "standard" }, ["des Wetters", "dem Wetter"]);

    it.each([
        ["text and Blanks in order", ["Mit ", DEM, " Hund."], "Mit dem Hund."],
        ["a Blank at the start, one at the end and two in a row", [DES, " wegen ", DEM, DEM], "des Wetters wegen demdem"],
        ["only a Blank", [DEM], "dem"],
    ])("joins %s", (_name, sentence, text) => {
        expect(originalText(sentence)).toBe(text);
    });
});
