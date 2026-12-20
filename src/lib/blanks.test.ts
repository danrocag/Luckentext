import { describe, expect, it } from "vitest";
import { type Blank, gradeOf } from "$lib/blanks";

const blank = (observed: string, correct: Blank["correct"], candidates: string[]): Blank => ({
    observed,
    correct,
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
