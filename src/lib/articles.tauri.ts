import { BaseDirectory, mkdir, readDir, readTextFile, remove, writeTextFile } from "@tauri-apps/plugin-fs";
import { path } from "@tauri-apps/api";
import { open } from "@tauri-apps/plugin-dialog";
import {
    type ArticleRef,
    type EditableArticleFiles,
    type ProgressRecords,
    EXTENSION,
    createDeclImporter,
    createEditableArticleStore,
} from "$lib/articles";
import { notices } from "$lib/notices.tauri";

const baseDir = BaseDirectory.AppData;

/**
 * Makes `dir` before its first use. Remembered so mkdir runs once per app
 * session; forgotten on failure so the next store call tries again.
 */
function dirMaker(dir: string): () => Promise<void> {
    let ready: Promise<void> | undefined;
    return () => {
        ready ??= mkdir(dir, { baseDir, recursive: true }).catch((e) => {
            ready = undefined;
            throw e;
        });
        return ready;
    };
}

/** The only code that knows where Articles live on disk. */
function createTauriArticleFiles(): EditableArticleFiles {
    const dir = "db";
    const ensureDir = dirMaker(dir);

    return {
        async list() {
            await ensureDir();
            const entries = await readDir(dir, { baseDir });
            return entries.filter((entry) => entry.isFile).map((entry) => entry.name);
        },
        async read(name) {
            await ensureDir();
            return readTextFile(await path.join(dir, name), { baseDir });
        },
        async write(name, text) {
            await ensureDir();
            await writeTextFile(await path.join(dir, name), text, { baseDir });
        },
        async remove(name) {
            await ensureDir();
            await remove(await path.join(dir, name), { baseDir });
        },
    };
}

/** The only code that knows where Progress lives on disk. */
function createTauriProgressRecords(): ProgressRecords {
    const dir = "progress";
    const ensureDir = dirMaker(dir);
    const nameOf = (ref: ArticleRef) => ref.slice(0, -EXTENSION.length) + ".json";

    // Not the plugin's `exists`: it answers false on an I/O error too, which
    // would pass an unreadable record off as a missing one and overwrite it.
    async function isThere(name: string): Promise<boolean> {
        await ensureDir();
        const entries = await readDir(dir, { baseDir });
        return entries.some((entry) => entry.name === name);
    }

    return {
        async read(ref) {
            const name = nameOf(ref);
            if (!(await isThere(name))) return null;
            return readTextFile(await path.join(dir, name), { baseDir });
        },
        async write(ref, text) {
            await ensureDir();
            await writeTextFile(await path.join(dir, nameOf(ref)), text, { baseDir });
        },
        async remove(ref) {
            const name = nameOf(ref);
            if (!(await isThere(name))) return;
            await remove(await path.join(dir, name), { baseDir });
        },
    };
}

/** The app's Article store. Creating it does no I/O. */
export const articles = createEditableArticleStore(createTauriArticleFiles(), createTauriProgressRecords());

/**
 * Imports the decl file at `path`, an absolute path picked by the learner.
 * Null means it was imported before and the learner declined to replace it.
 */
export const importDeclFile = createDeclImporter(
    articles,
    (path) => readTextFile(path),
    (article) =>
        notices.confirm(
            `"${article.title}" has already been imported. Replace it? Your progress is kept for every sentence whose text has not changed.`,
        ),
);

/** Asks the learner for a decl file. Null means they cancelled. */
export async function pickDeclFile(): Promise<string | null> {
    return open({
        multiple: false,
        directory: false,
        filters: [
            {
                name: "Declension Analyzer Article",
                extensions: ["json", "decl"],
            },
        ],
    });
}
