import { BaseDirectory, mkdir, readDir, readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { path } from "@tauri-apps/api";
import { type ArticleFiles, createArticleStore, createDeclImporter } from "$lib/articles";

/** The only code that knows where Articles live on disk. */
function createTauriArticleFiles(): ArticleFiles {
    const dir = "db";
    const baseDir = BaseDirectory.AppData;

    // Remembered so mkdir runs once per app session; forgotten on failure so
    // the next store call tries again.
    let ready: Promise<void> | undefined;
    function ensureDir(): Promise<void> {
        ready ??= mkdir(dir, { baseDir, recursive: true }).catch((e) => {
            ready = undefined;
            throw e;
        });
        return ready;
    }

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
    };
}

/** The app's Article store. Creating it does no I/O. */
export const articles = createArticleStore(createTauriArticleFiles());

/** Imports the decl file at `path`, an absolute path picked by the learner. */
export const importDeclFile = createDeclImporter(articles, (path) => readTextFile(path));
