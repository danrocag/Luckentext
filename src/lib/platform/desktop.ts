import { articles, importDeclFile, pickDeclFile } from "$lib/articles.tauri";
import { notices } from "$lib/notices.tauri";
import type { Platform } from "./platform";

// Exports `platform` and nothing else: TypeScript reads this module for
// `#platform` on every platform, so it would miss an export the others lack.
export const platform: Platform = {
    articles,
    notices,
    editing: {
        async importArticle() {
            const path = await pickDeclFile();
            if (path !== null) await importDeclFile(path);
        },
        deleteArticle: (ref) => articles.deleteArticle(ref),
    },
    creditFor: () => null,
};
