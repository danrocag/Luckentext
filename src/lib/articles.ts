import { type Word } from "$lib/words";
import { isArticle, parseDecl } from "$lib/decl";

export type ArticleEntry = {
    sentence: Word[],
    completed?: boolean
}

export type Article = {
    title: string,
    origin: string,
    content: ArticleEntry[]
}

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
    write(name: string, text: string): Promise<void>;
}

export type ArticleStore = {
    addArticle(article: Article): Promise<ArticleRef>;
    listArticles(): Promise<{ articles: ArticleMetadata[]; unreadable: number }>;
    getSentence(ref: SentenceRef): Promise<Word[]>;
    markCompleted(ref: SentenceRef): Promise<void>;
    randomSentence(): Promise<SentenceRef | null>;
}

export function createMemoryArticleFiles(initial: Record<string, string> = {}): ArticleFiles {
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
    };
}

const EXTENSION = ".decl";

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

export function createArticleStore(
    files: ArticleFiles,
    random: () => number = Math.random,
): ArticleStore {
    type Stored = { ref: ArticleRef, article: Article };

    /** Stray files are skipped here, so no caller ever sees one. */
    async function articleNames(): Promise<string[]> {
        const names = await files.list();
        return names.filter((name) => name.endsWith(EXTENSION)).sort();
    }

    async function readArticle(name: string): Promise<Article | null> {
        try {
            return parseDecl(await files.read(name));
        } catch {
            return null;
        }
    }

    async function readAll(): Promise<{ readable: Stored[], unreadable: number, names: string[] }> {
        const names = await articleNames();
        const articles = await Promise.all(names.map(readArticle));
        const readable: Stored[] = [];
        articles.forEach((article, i) => {
            if (article !== null) readable.push({ ref: names[i], article });
        });
        return { readable, unreadable: names.length - readable.length, names };
    }

    async function resolve(ref: SentenceRef): Promise<Article> {
        const stale = new ArticleStoreError(
            "stale-ref",
            "This sentence is no longer available. Try a new sentence.",
        );
        const names = await articleNames();
        if (!names.includes(ref.article)) throw stale;
        const article = await readArticle(ref.article);
        if (article === null) throw stale;
        if (!Number.isInteger(ref.index) || ref.index < 0 || ref.index >= article.content.length) {
            throw stale;
        }
        return article;
    }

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
        async addArticle(article) {
            if (!isArticle(article)) {
                throw new ArticleStoreError(
                    "invalid",
                    "This article cannot be used for practice: it has no sentences or is malformed.",
                );
            }
            const { readable, names } = await readAll();
            if (readable.some((stored) => isSameArticle(stored.article, article))) {
                throw new ArticleStoreError(
                    "duplicate",
                    `"${article.title}" has already been imported.`,
                );
            }
            const ref = mintRef(article.title, names);
            await files.write(ref, JSON.stringify(article));
            return ref;
        },

        async listArticles() {
            const { readable, unreadable } = await readAll();
            const articles = readable.map(({ ref, article }) => ({
                ref,
                title: article.title,
                origin: article.origin,
                completed:
                    article.content.filter((entry) => entry.completed).length /
                    article.content.length,
            }));
            return { articles, unreadable };
        },

        async getSentence(ref) {
            const article = await resolve(ref);
            return article.content[ref.index].sentence;
        },

        async markCompleted(ref) {
            const article = await resolve(ref);
            article.content[ref.index].completed = true;
            await files.write(ref.article, JSON.stringify(article));
        },

        async randomSentence() {
            const { readable } = await readAll();
            if (readable.length === 0) return null;
            const pick = (length: number) => Math.min(Math.floor(random() * length), length - 1);
            const { ref, article } = readable[pick(readable.length)];
            return { article: ref, index: pick(article.content.length) };
        },
    };
}

/**
 * Builds the decl-file importer: one source of Articles, sitting on top of
 * the store. `readText` reads the file the learner picked, wherever it is.
 */
export function createDeclImporter(
    store: Pick<ArticleStore, "addArticle">,
    readText: (path: string) => Promise<string>,
): (path: string) => Promise<ArticleRef> {
    return async (path) => {
        const article = parseDecl(await readText(path));
        if (article === null) {
            throw new ArticleStoreError(
                "invalid",
                "This file is not a valid article: it is malformed or has no sentences.",
            );
        }
        return store.addArticle(article);
    };
}
