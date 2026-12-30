import type { ArticleRef } from "$lib/articles";
import type { Credit } from "$lib/platform/platform";

/** Per published Article, the Wikipedia article it was adapted from. */
export const credits: Readonly<Record<ArticleRef, Credit>> = {
    "papageien.decl": {
        title: "Papageien",
        url: "https://de.wikipedia.org/wiki/Papageien",
        authorsUrl: "https://de.wikipedia.org/w/index.php?title=Papageien&action=history",
    },
};
