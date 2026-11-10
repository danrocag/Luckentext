// The decl file format: the JSON text an Article is stored and exchanged as.

import { isWord } from "$lib/words";
import { type Article, type ArticleEntry } from "$lib/articles";

function isArticleEntry(x: unknown): x is ArticleEntry {
    if (typeof x !== "object" || x === null) return false;
    const e = x as ArticleEntry;
    return Array.isArray(e.sentence) && e.sentence.every(isWord)
        && (e.completed === undefined || typeof e.completed === "boolean");
}

/** An Article with no Sentences is invalid. */
export function isArticle(x: unknown): x is Article {
    if (typeof x !== "object" || x === null) return false;
    const a = x as Article;
    return typeof a.origin === "string"
        && typeof a.title === "string"
        && Array.isArray(a.content)
        && a.content.length > 0
        && a.content.every(isArticleEntry)
}

export function parseDecl(s: string): Article | null {
    try {
        const json: unknown = JSON.parse(s);
        return isArticle(json) ? json : null;
    } catch {
        return null;
    }
}
