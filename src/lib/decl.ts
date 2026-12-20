// The decl file format: the Declension Analyzer's output (format_version 1),
// plus the `completed` list the store owns.

import { z } from "zod";
import { type Piece, PieceSchema, isBlank } from "$lib/blanks";

const NOT_TEXT = "it is missing or is not text";

const OLD_FORMAT = "this file is in an old format and must be regenerated with the Declension Analyzer";

const NOT_COMPLETED = "it is not a list of sentence numbers";

/** Where the Blank comes among the options of `PieceSchema`, a union of text and Blank. */
const BLANK_OPTION = 1;

export const SentenceSchema = z
    .array(PieceSchema, "it is not a list of text and Blanks")
    .refine((pieces) => pieces.some(isBlank), "it has no Blank");

/**
 * An Article with no Sentences is invalid. Fields the app does not use, such
 * as `rejected` or a Blank's `topics`, are not checked.
 */
export const ArticleSchema = z
    .object({
        format_version: z.literal(1, {
            error: (issue) => (issue.input === undefined ? OLD_FORMAT : "only version 1 is supported"),
        }),
        title: z.string(NOT_TEXT),
        origin: z.string(NOT_TEXT),
        sentences: z.array(SentenceSchema, "the article has no list of sentences").min(1, "the article has no sentences"),
        /** The indices of the completed Sentences. Absent means none. */
        completed: z.array(z.number(NOT_COMPLETED).int(NOT_COMPLETED).nonnegative(NOT_COMPLETED), NOT_COMPLETED).optional(),
    })
    .superRefine(({ sentences, completed = [] }, ctx) => {
        if (completed.some((index) => index >= sentences.length)) {
            ctx.addIssue({ code: "custom", path: ["completed"], message: NOT_COMPLETED });
            return;
        }
        const repeated = completed.find((index, i) => completed.indexOf(index) !== i);
        if (repeated !== undefined) {
            ctx.addIssue({ code: "custom", path: ["completed"], message: `sentence ${repeated + 1} is listed twice` });
        }
    });

export type Article = z.infer<typeof ArticleSchema>;

/** `reason` is written for the learner and names the first thing that is wrong. */
export type ArticleCheck = { ok: true; article: Article } | { ok: false; reason: string };

export function isArticle(x: unknown): x is Article {
    return ArticleSchema.safeParse(x).success;
}

/**
 * Names where in an Article `issue` is, counting Sentences and Blanks from 1.
 * `input` is the value that was checked.
 */
function reasonOf(issue: z.core.$ZodIssue, input: unknown): string {
    const [field, sentence, piece] = issue.path;
    if (field === "format_version" && issue.message === OLD_FORMAT) return OLD_FORMAT;
    if (typeof field === "string" && field !== "sentences") {
        return `${field}: ${issue.message}`;
    }
    if (field !== "sentences" || typeof sentence !== "number") return issue.message;
    const where = `Sentence ${sentence + 1}`;
    if (typeof piece !== "number") return `${where}: ${issue.message}`;

    // A Blank that is an object but fails its own checks comes as a union
    // issue holding the Blank's issue; anything else is not a piece at all.
    const blankIssue = issue.code === "invalid_union" ? issue.errors[BLANK_OPTION]?.[0] : issue;
    if (blankIssue === undefined || blankIssue.path.length === 0 && issue.code === "invalid_union") {
        return `${where}: piece ${piece + 1} is neither text nor a Blank`;
    }
    // Every piece before the first problem is valid, so each non-text one is a Blank.
    const pieces = (input as { sentences: Piece[][] }).sentences[sentence];
    const blank = pieces.slice(0, piece).filter(isBlank).length + 1;
    return `${where}, Blank ${blank}: ${blankIssue.message}`;
}

export function checkArticle(x: unknown): ArticleCheck {
    const parsed = ArticleSchema.safeParse(x);
    if (!parsed.success) return { ok: false, reason: reasonOf(parsed.error.issues[0], x) };
    // The value itself, not zod's copy, so fields the schema does not know
    // survive a later rewrite of the file.
    return { ok: true, article: x as Article };
}

export function parseDecl(s: string): ArticleCheck {
    let json: unknown;
    try {
        json = JSON.parse(s);
    } catch {
        return { ok: false, reason: "the file is not valid JSON" };
    }
    return checkArticle(json);
}
