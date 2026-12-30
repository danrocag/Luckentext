import { describe, expect, it } from "vitest";
import { credits } from "$lib/platform/credits";
import { platform as desktop } from "$lib/platform/desktop";
import { platform as web } from "$lib/platform/web";

// Only the names are read: the files are never loaded.
const published = Object.keys(import.meta.glob("/gh_pages_static/articles/*.decl")).map((path) =>
    path.slice(path.lastIndexOf("/") + 1),
);

describe("credits", () => {
    it("has exactly one credit per published Article", () => {
        expect(Object.keys(credits).sort()).toEqual(published.sort());
    });

    it("looks up the Article's credit on the web", () => {
        expect(web.creditFor("papageien.decl")).toEqual(credits["papageien.decl"]);
    });

    it("gives null on the web for an Article without a credit", () => {
        expect(web.creditFor("andere.decl")).toBeNull();
    });

    it("gives no credit on the desktop, even for a published Article", () => {
        expect(desktop.creditFor("papageien.decl")).toBeNull();
    });
});
