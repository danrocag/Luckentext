import { z } from "zod";
import { type Sentence, originalText } from "$lib/blanks";
import { type Article, checkArticle, parseDecl } from "$lib/decl";

export type { Article } from "$lib/decl";

/** Opaque handle minted by the store. Callers never build or inspect one. */
export type ArticleRef = string;

export type SentenceRef = {
    article: ArticleRef,
    index: number
}

export type ArticleMetadata = {
    ref: ArticleRef,
    title: string,
    origin: string,
    /** Completed Sentences divided by total Sentences. */
    completed: number
}

export type ArticleStoreErrorKind = "duplicate" | "invalid" | "stale-ref";

export class ArticleStoreError extends Error {
    readonly kind: ArticleStoreErrorKind;

    constructor(kind: ArticleStoreErrorKind, message: string) {
        super(message);
        this.name = "ArticleStoreError";
        this.kind = kind;
    }
}

/** The filesystem seam under the store: a flat directory of text files. */
export type ArticleFiles = {
    /** Names in the store directory. */
    list(): Promise<string[]>;
    read(name: string): Promise<string>;
}

export type EditableArticleFiles = ArticleFiles & {
    write(name: string, text: string): Promise<void>;
    remove(name: string): Promise<void>;
}

/** One text record per Article. */
export type ProgressRecords = {
    /** Null when there is no record. Rejects when it exists but cannot be read. */
    read(ref: ArticleRef): Promise<string | null>;
    write(ref: ArticleRef, text: string): Promise<void>;
    /** Does nothing when there is no record. */
    remove(ref: ArticleRef): Promise<void>;
}

/** All the web version will need. The Practice session uses a subset of it. */
export type ArticleStore = {
    listArticles(): Promise<{ articles: ArticleMetadata[]; unreadable: number }>;
    getSentence(ref: SentenceRef): Promise<Sentence>;
    markCompleted(ref: SentenceRef): Promise<void>;
    randomSentence(): Promise<SentenceRef | null>;
}

/** Editable store for use in desktop. */
export type EditableArticleStore = ArticleStore & {
    addArticle(article: Article): Promise<ArticleRef>;
    replaceArticle(article: Article): Promise<ArticleRef>;
    deleteArticle(ref: ArticleRef): Promise<void>;
}

export function createMemoryArticleFiles(initial: Record<string, string> = {}): EditableArticleFiles {
    const files = new Map<string, string>(Object.entries(initial));
    return {
        async list() {
            return [...files.keys()];
        },
        async read(name) {
            const text = files.get(name);
            if (text === undefined) throw new Error(`No such file: ${name}`);
            return text;
        },
        async write(name, text) {
            files.set(name, text);
        },
        async remove(name) {
            if (!files.delete(name)) throw new Error(`No such file: ${name}`);
        },
    };
}

export function createMemoryProgressRecords(initial: Record<ArticleRef, string> = {}): ProgressRecords {
    const records = new Map<ArticleRef, string>(Object.entries(initial));
    return {
        async read(ref) {
            return records.get(ref) ?? null;
        },
        async write(ref, text) {
            records.set(ref, text);
        },
        async remove(ref) {
            records.delete(ref);
        },
    };
}

/** Ends the name of every Article file, and so every ref. */
export const EXTENSION = ".decl";

function slug(title: string): string {
    const s = title
        .toLowerCase()
        .replaceAll("ß", "ss")
        .normalize("NFKD")
        .replace(/\p{Mark}/gu, "")
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 60)
        .replace(/^-+|-+$/g, "");
    return s === "" ? "article" : s;
}

function isSameArticle(a: Article, b: Article): boolean {
    return a.title === b.title && a.origin === b.origin;
}

const ProgressSchema = z.object({
    version: z.literal(1),
    /** The original texts of the completed Sentences. */
    completed: z.array(z.string()),
});

/** A missing or damaged record holds nothing, so the next completion overwrites it. */
function completedIn(record: string | null): string[] {
    if (record === null) return [];
    try {
        return ProgressSchema.parse(JSON.parse(record)).completed;
    } catch {
        return [];
    }
}

type Stored = { ref: ArticleRef, article: Article };

const staleArticleError = () => new ArticleStoreError("stale-ref", "This article is no longer available.");

/** Stray files are skipped here, so no caller ever sees one. */
async function articleNames(files: ArticleFiles): Promise<string[]> {
    const names = await files.list();
    return names.filter((name) => name.endsWith(EXTENSION)).sort();
}

async function readArticle(files: ArticleFiles, name: string): Promise<Article | null> {
    try {
        const parsed = parseDecl(await files.read(name));
        return parsed.ok ? parsed.article : null;
    } catch {
        return null;
    }
}

async function readAll(files: ArticleFiles): Promise<{ readable: Stored[], unreadable: number, names: string[] }> {
    const names = await articleNames(files);
    const articles = await Promise.all(names.map((name) => readArticle(files, name)));
    const readable: Stored[] = [];
    articles.forEach((article, i) => {
        if (article !== null) readable.push({ ref: names[i], article });
    });
    return { readable, unreadable: names.length - readable.length, names };
}

export function createArticleStore(
    files: ArticleFiles,
    progress: ProgressRecords,
    random: () => number = Math.random,
): ArticleStore {
    async function resolve(ref: SentenceRef): Promise<Article> {
        const stale = new ArticleStoreError(
            "stale-ref",
            "This sentence is no longer available. Try a new sentence.",
        );
        const names = await articleNames(files);
        if (!names.includes(ref.article)) throw stale;
        const article = await readArticle(files, ref.article);
        if (article === null) throw stale;
        if (!Number.isInteger(ref.index) || ref.index < 0 || ref.index >= article.sentences.length) {
            throw stale;
        }
        return article;
    }

    return {
        async listArticles() {
            const { readable, unreadable } = await readAll(files);
            const articles = await Promise.all(readable.map(async ({ ref, article }) => {
                const texts = new Set(completedIn(await progress.read(ref)));
                const completed = article.sentences.filter((sentence) => texts.has(originalText(sentence)));
                return {
                    ref,
                    title: article.title,
                    origin: article.origin,
                    completed: completed.length / article.sentences.length,
                };
            }));
            return { articles, unreadable };
        },

        async getSentence(ref) {
            const article = await resolve(ref);
            return article.sentences[ref.index];
        },

        async markCompleted(ref) {
            const article = await resolve(ref);
            const text = originalText(article.sentences[ref.index]);
            // A failed read must reject here: writing anyway would lose what the record holds.
            const completed = completedIn(await progress.read(ref.article));
            if (completed.includes(text)) return;
            await progress.write(ref.article, JSON.stringify({ version: 1, completed: [...completed, text] }));
        },

        async randomSentence() {
            const { readable } = await readAll(files);
            if (readable.length === 0) return null;
            const pick = (length: number) => Math.min(Math.floor(random() * length), length - 1);
            const { ref, article } = readable[pick(readable.length)];
            return { article: ref, index: pick(article.sentences.length) };
        },
    };
}

function assertUsable(article: Article): void {
    const checked = checkArticle(article);
    if (!checked.ok) {
        throw new ArticleStoreError("invalid", `This article cannot be used for practice: ${checked.reason}.`);
    }
}

export function createEditableArticleStore(
    files: EditableArticleFiles,
    progress: ProgressRecords,
    random?: () => number,
): EditableArticleStore {
    function mintRef(title: string, names: string[]): ArticleRef {
        // Compared case-insensitively, as the real directory may be.
        const taken = new Set(names.map((name) => name.toLowerCase()));
        const base = slug(title);
        let name = base + EXTENSION;
        for (let n = 2; taken.has(name); n++) {
            name = `${base}-${n}${EXTENSION}`;
        }
        return name;
    }

    return {
        ...createArticleStore(files, progress, random),

        async addArticle(article) {
            assertUsable(article);
            const { readable, names } = await readAll(files);
            if (readable.some((stored) => isSameArticle(stored.article, article))) {
                throw new ArticleStoreError(
                    "duplicate",
                    `"${article.title}" has already been imported.`,
                );
            }
            const ref = mintRef(article.title, names);
            // A ref can be reused, so clear what an earlier Article may have left, and do
            // it first: if that fails, no Article must be there to inherit it.
            await progress.remove(ref);
            await files.write(ref, JSON.stringify(article));
            return ref;
        },

        async replaceArticle(article) {
            assertUsable(article);
            const { readable } = await readAll(files);
            const stored = readable.find((candidate) => isSameArticle(candidate.article, article));
            if (stored === undefined) throw staleArticleError();
            await files.write(stored.ref, JSON.stringify(article));
            return stored.ref;
        },

        async deleteArticle(ref) {
            // Never a stray file, which is not ours to delete.
            if (!(await articleNames(files)).includes(ref)) throw staleArticleError();
            // Progress goes first: if that fails the Article stays and can be deleted
            // again, rather than leaving a record that no Article owns.
            await progress.remove(ref);
            await files.remove(ref);
        },
    };
}

/**
 * Builds the decl-file importer: one source of Articles, sitting on top of
 * the store. `readText` reads the file the learner picked, wherever it is.
 */
export function createDeclImporter(
    store: Pick<EditableArticleStore, "addArticle" | "replaceArticle">,
    readText: (path: string) => Promise<string>,
    confirmReplace: (article: Article) => Promise<boolean>,
): (path: string) => Promise<ArticleRef | null> {
    return async (path) => {
        const parsed = parseDecl(await readText(path));
        if (!parsed.ok) {
            throw new ArticleStoreError("invalid", `This file is not a valid article: ${parsed.reason}.`);
        }
        try {
            return await store.addArticle(parsed.article);
        } catch (error) {
            if (!(error instanceof ArticleStoreError && error.kind === "duplicate")) throw error;
            if (!(await confirmReplace(parsed.article))) return null;
            return store.replaceArticle(parsed.article);
        }
    };
}
