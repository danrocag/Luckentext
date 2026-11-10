import { type Word, isWord } from "$lib/words";

export type DeclEntry = {
    sentence: Word[],
    completed?: boolean
}

export type ArticleMetadata=  {
    title: string,
    origin: string,
    completed: number
}

export type Decl = {
    title: string,
    origin: string,
    content: DeclEntry[]
}

function isDeclEntry(x: unknown): x is DeclEntry {
    if (typeof x !== "object" || x === null) return false;
    const e = x as DeclEntry;
    return Array.isArray(e.sentence) && e.sentence.every(isWord)
        && (e.completed === undefined || typeof e.completed === "boolean");
}

function isDecl(x: unknown): x is Decl {
    if (typeof x !== "object" || x === null) return false;
    const d = x as Decl;
    return typeof d.origin === "string"
        && typeof d.title === "string"
        && Array.isArray(d.content)
        && d.content.every(isDeclEntry)
}

export function parseDecl(s: string): Decl | null {
    try {
        const json: unknown = JSON.parse(s);
        return isDecl(json) ? json : null;
    } catch {
        return null;
    }
}
