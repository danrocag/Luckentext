import { type ArticleFiles, type ArticleRef, type ProgressRecords, createArticleStore } from "$lib/articles";

/** The folder of published Articles. What follows it in a path is the ref. */
const DIR = "/gh_pages_static/articles/";

/**
 * The text of every published Article, by path. Eager, so that a tab left open
 * during a deployment never asks for a file that is gone.
 */
const texts = import.meta.glob<string>("/gh_pages_static/articles/*.decl", {
    query: "?raw",
    import: "default",
    eager: true,
});

/**
 * The Articles published with the web version. A file name is the Article's
 * ref, so renaming a file resets its Progress.
 */
export function createWebArticleFiles(): ArticleFiles {
    const files = new Map(Object.entries(texts).map(([path, text]) => [path.slice(DIR.length), text]));
    return {
        async list() {
            return [...files.keys()];
        },
        async read(name) {
            const text = files.get(name);
            if (text === undefined) throw new Error(`No such file: ${name}`);
            return text;
        },
    };
}

/**
 * Progress in the browser. Other sites of the same GitHub account share this
 * storage, hence the prefix; never call `clear()`.
 */
export function createWebProgressRecords(): ProgressRecords {
    const keyOf = (ref: ArticleRef) => `luckentext:progress:${ref}`;
    return {
        async read(ref) {
            return localStorage.getItem(keyOf(ref));
        },
        async write(ref, text) {
            localStorage.setItem(keyOf(ref), text);
        },
        async remove(ref) {
            localStorage.removeItem(keyOf(ref));
        },
    };
}

/** The web version's Article store. Creating it does not touch the storage. */
export const articles = createArticleStore(createWebArticleFiles(), createWebProgressRecords());
