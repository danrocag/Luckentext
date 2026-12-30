import { articles } from "$lib/articles.web";
import { notices } from "$lib/notices.web";
import { credits } from "$lib/platform/credits";
import type { Platform } from "./platform";

/** The web version: a fixed set of Articles, with Progress in the browser. */
export const platform: Platform = {
    articles,
    notices,
    editing: null,
    creditFor: (ref) => credits[ref] ?? null,
};
