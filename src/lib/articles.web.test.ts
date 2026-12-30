import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { articles, createWebArticleFiles, createWebProgressRecords } from "$lib/articles.web";
import { originalText } from "$lib/blanks";
import { parseDecl } from "$lib/decl";

const REF = "papageien.decl";
const KEY = "luckentext:progress:papageien.decl";

/** Every file in the folder, whatever its extension, found without the adapter. */
const published = Object.keys(import.meta.glob("../../gh_pages_static/articles/*", { query: "?raw" }))
    .map((path) => path.split("/").at(-1)!);

/** Vitest has no DOM, so this stands in for the browser's storage. */
function fakeStorage(initial: Record<string, string> = {}) {
    const items = new Map(Object.entries(initial));
    return {
        items,
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => void items.set(key, value),
        removeItem: (key: string) => void items.delete(key),
    };
}

let storage: ReturnType<typeof fakeStorage>;

beforeEach(() => {
    storage = fakeStorage();
    vi.stubGlobal("localStorage", storage);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("published Articles", () => {
    const files = createWebArticleFiles();

    it("are named after their files", async () => {
        expect(published).toContain(REF);
        expect((await files.list()).sort()).toEqual([...published].sort());
    });

    it.each(published)("%s is a valid Article", async (name) => {
        const parsed = parseDecl(await files.read(name));
        expect(parsed.ok ? "valid" : parsed.reason).toBe("valid");
    });

    it("cannot be read under a name that is not there", async () => {
        await expect(files.read("nope.decl")).rejects.toThrow("nope.decl");
    });
});

describe("web Progress", () => {
    const progress = createWebProgressRecords();

    it("has no record at first", async () => {
        expect(await progress.read(REF)).toBeNull();
    });

    it("is written under a prefixed key and read back", async () => {
        await progress.write(REF, "record");
        expect([...storage.items]).toEqual([[KEY, "record"]]);
        expect(await progress.read(REF)).toBe("record");
    });

    it("leaves other keys alone when removed", async () => {
        const others = { "other-site": "theirs", "luckentext:progress:other.decl": "kept", [REF]: "unprefixed" };
        storage = fakeStorage({ ...others, [KEY]: "record" });
        vi.stubGlobal("localStorage", storage);
        await progress.remove(REF);
        expect(Object.fromEntries(storage.items)).toEqual(others);
        await progress.remove(REF); // no record any more: does nothing
    });

    it.each([
        ["getItem", () => progress.read(REF)],
        ["setItem", () => progress.write(REF, "record")],
        ["removeItem", () => progress.remove(REF)],
    ] as const)("lets an exception from %s through", async (method, call) => {
        const error = new Error("storage is blocked");
        storage[method] = () => {
            throw error;
        };
        await expect(call()).rejects.toBe(error);
    });
});

describe("the web version's store", () => {
    it("keeps Progress in localStorage", async () => {
        const ref = { article: REF, index: 0 };
        const text = originalText(await articles.getSentence(ref));
        await articles.markCompleted(ref);

        expect(JSON.parse(storage.items.get(KEY)!)).toEqual({ version: 1, completed: [text] });
        const listing = await articles.listArticles();
        expect(listing.unreadable).toBe(0);
        expect(listing.articles.find((a) => a.ref === REF)?.completed).toBeGreaterThan(0);
    });
});
