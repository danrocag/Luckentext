// What a platform supplies to the pages, which import it from `#platform`.
// Which module that is, is decided at build time: see docs/adr/0004-platform-chosen-at-build-time.md.

import type { ArticleRef, ArticleStore } from "$lib/articles";
import type { Notices } from "$lib/notices";

export type Platform = {
    articles: ArticleStore;
    notices: Notices;
    /** Null where the Articles are fixed. */
    editing: Editing | null;
};

/** What the learner can do to the collection of Articles, where that is possible. */
export type Editing = {
    /** Asks for a decl file and imports it. Does nothing when the learner cancels. */
    importArticle(): Promise<void>;
    deleteArticle(ref: ArticleRef): Promise<void>;
};
