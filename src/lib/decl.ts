// The decl file format: the JSON text an Article is stored and exchanged as.

import { z } from "zod";
import { WordSchema } from "$lib/words";

const NOT_TEXT = "it is missing or is not text";

const NO_WORDS = "it has no list of words";

export const ArticleEntrySchema = z.object(
    {
        sentence: z.array(WordSchema, NO_WORDS),
        completed: z.boolean("completed must be true or false").optional(),
    },
    NO_WORDS,
);

/** An Article with no Sentences is invalid. */
export const ArticleSchema = z.object({
    title: z.string(NOT_TEXT),
    origin: z.string(NOT_TEXT),
    content: z.array(ArticleEntrySchema, "the article has no list of sentences").min(1, "the article has no sentences"),
});

export type ArticleEntry = z.infer<typeof ArticleEntrySchema>;
export type Article = z.infer<typeof ArticleSchema>;

/** `reason` is written for the learner and names the first thing that is wrong. */
export type ArticleCheck = { ok: true; article: Article } | { ok: false; reason: string };

export function isArticle(x: unknown): x is Article {
    return ArticleSchema.safeParse(x).success;
}

/** Names where in an Article an issue is, counting Sentences and words from 1. */
function reasonOf({ path, message }: z.core.$ZodIssue): string {
    const [field, sentence, inner, word] = path;
    if (field === "content" && typeof sentence === "number") {
        return inner === "sentence" && typeof word === "number"
            ? `Sentence ${sentence + 1}, word ${word + 1}: ${message}`
            : `Sentence ${sentence + 1}: ${message}`;
    }
    if (path.length === 1 && (field === "title" || field === "origin")) return `${field}: ${message}`;
    return message;
}

export function checkArticle(x: unknown): ArticleCheck {
    const parsed = ArticleSchema.safeParse(x);
    if (!parsed.success) return { ok: false, reason: reasonOf(parsed.error.issues[0]) };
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
