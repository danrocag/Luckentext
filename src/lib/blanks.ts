// The pieces of a Sentence: running text and Blanks, as the Declension
// Analyzer writes them.

import { z } from "zod";

export const VerdictSchema = z.enum(["standard", "marked"], 'a Verdict must be "standard" or "marked"');

/** The status of a correct Candidate form. A Distractor has none. */
export type Verdict = z.infer<typeof VerdictSchema>;

/** How a choice for a Blank is graded: its Verdict, or wrong for a Distractor or no choice. */
export type Grade = Verdict | "wrong";

const NOT_FORMS = "its candidate forms are missing or are not a list of text";

const NOT_STEPS = "its explanation is missing or is not a list of text";

/**
 * A Blank as stored. Its fields are checked one by one here; the rules that
 * relate them to each other are checked by `BlankSchema`.
 */
const BlankFieldsSchema = z.object({
    observed: z.string("its observed form is missing or is not text"),
    /** The dictionary form of the word, shown in the empty Blank. */
    lemma: z.string("its lemma is missing or is not text"),
    candidates: z.array(z.string(NOT_FORMS), NOT_FORMS),
    correct: z.record(z.string(), VerdictSchema, "its correct forms are missing or are not a map from forms to Verdicts"),
    explanation: z.array(z.string(NOT_STEPS), NOT_STEPS),
});

export const BlankSchema = BlankFieldsSchema.superRefine((blank, ctx) => {
    const { observed, candidates, correct } = blank;
    if (candidates.length < 2) {
        ctx.addIssue({ code: "custom", path: ["candidates"], message: "it has fewer than two candidate forms" });
        return;
    }
    const repeated = candidates.find((form, i) => candidates.indexOf(form) !== i);
    if (repeated !== undefined) {
        ctx.addIssue({ code: "custom", path: ["candidates"], message: `the candidate form "${repeated}" appears twice` });
        return;
    }
    const stray = Object.keys(correct).find((form) => !candidates.includes(form));
    if (stray !== undefined) {
        ctx.addIssue({ code: "custom", path: ["correct"], message: `the correct form "${stray}" is not a candidate form` });
        return;
    }
    if (!Object.hasOwn(correct, observed)) {
        ctx.addIssue({ code: "custom", path: ["observed"], message: `the observed form "${observed}" is not a correct form` });
    }
});

export type Blank = z.infer<typeof BlankSchema>;

/** Text, kept verbatim with its spaces and punctuation, or a Blank. */
export const PieceSchema = z.union([z.string(), BlankSchema]);

export type Piece = z.infer<typeof PieceSchema>;

/** Reading the text and each Blank's Observed form in order gives back the original sentence. */
export type Sentence = Piece[];

export function isBlank(piece: Piece): piece is Blank {
    return typeof piece !== "string";
}

/** The Blanks of a Sentence, in order. A Blank's index is its position in this list. */
export function blanksOf(sentence: Sentence): Blank[] {
    return sentence.filter(isBlank);
}

/**
 * The sentence as it was written: its text and Observed forms joined in order.
 * Progress records a Sentence by this, because its index shifts when an
 * Article changes.
 */
export function originalText(sentence: Sentence): string {
    return sentence.map((piece) => (isBlank(piece) ? piece.observed : piece)).join("");
}

/** `null` is no choice, which is wrong. */
export function gradeOf(blank: Blank, form: string | null): Grade {
    if (form === null || !Object.hasOwn(blank.correct, form)) return "wrong";
    return blank.correct[form];
}

/** How many characters a Blank must fit: its longest Candidate form, or its Lemma if that is longer. */
export function blankWidth(blank: Blank): number {
    return Math.max(blank.lemma.length, ...blank.candidates.map((form) => form.length));
}

/**
 * The Candidate forms that start or end with `typed`, ignoring case, in file
 * order. Every form matches when nothing is typed.
 */
export function typeAheadMatches(blank: Blank, typed: string): string[] {
    const letters = typed.toLowerCase();
    return blank.candidates.filter((form) => {
        const lower = form.toLowerCase();
        return lower.startsWith(letters) || lower.endsWith(letters);
    });
}
