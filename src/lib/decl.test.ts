import { describe, expect, it } from "vitest";
import { parseDecl } from "$lib/decl";

const article = (sentence: unknown[], extra: object = {}) =>
    JSON.stringify({
        title: "Titel",
        origin: "Quelle",
        content: [{ sentence, ...extra }],
    });

describe("parseDecl", () => {
    it("parses a valid Article", () => {
        const parsed = parseDecl(
            article(["Mit", { full: "dem", prefix: "de" }], { completed: true }),
        );
        expect(parsed).toEqual({
            title: "Titel",
            origin: "Quelle",
            content: [
                {
                    sentence: ["Mit", { full: "dem", prefix: "de" }],
                    completed: true,
                },
            ],
        });
    });

    it.each([
        ["invalid JSON", "{"],
        ["a non-object", "1"],
        ["a missing title", JSON.stringify({ origin: "Quelle", content: [] })],
        ["a non-array content", JSON.stringify({ title: "T", origin: "Q", content: 1 })],
        ["a non-boolean completed", article(["Mit"], { completed: "yes" })],
        ["a Hole whose full does not start with its prefix", article([{ full: "dem", prefix: "da" }])],
    ])("rejects %s", (_name, input) => {
        expect(parseDecl(input)).toBeNull();
    });

    it("keeps an Article containing a zero-ending Hole", () => {
        const hole = { full: "ein", prefix: "ein" };
        expect(parseDecl(article([hole]))?.content[0].sentence).toEqual([hole]);
    });
});
