import { describe, expect, it, vi } from "vitest";
import { ExplanationError, createExplainer, loadExplainer } from "$lib/explain";
import type { Settings } from "$lib/settings";
import type { Word } from "$lib/words";

const SENTENCE: Word[] = ["Er", "hilft", { full: "einem", prefix: "ein" }, { full: "Kind", prefix: "Kind" }];

const SETTINGS: Settings = { apiKey: "sk-test", model: "some/model" };

const entry = (word: string) => ({
    word,
    casus: "Dativ",
    genus: "Neutrum",
    numerus: "Singular",
    details: "helfen regiert den Dativ.",
});

/** An OpenRouter chat completion whose message content is `content`. */
const completion = (content: unknown) =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

const explanation = (...words: string[]) => completion(JSON.stringify({ entries: words.map(entry) }));

type Fetch = typeof fetch;

function setup(respond: Fetch, settings: Settings = SETTINGS) {
    const fetch = vi.fn<Fetch>(respond);
    const current = { ...settings };
    const explain = createExplainer({ fetch, settings: async () => ({ ...current }) });
    /** The JSON body of the `n`th request. */
    const body = (n = 0) => JSON.parse(fetch.mock.calls[n][1]?.body as string);
    return { fetch, explain, body, settings: current };
}

async function errorOf(promise: Promise<unknown>): Promise<ExplanationError> {
    const error = await promise.then(
        () => undefined,
        (e: unknown) => e,
    );
    if (!(error instanceof ExplanationError)) throw new Error(`Expected an ExplanationError, got ${error}`);
    return error;
}

describe("Explainer", () => {
    it("does no I/O when created", () => {
        const fetch = vi.fn<Fetch>();
        const settings = vi.fn(async () => SETTINGS);
        createExplainer({ fetch, settings });
        expect(fetch).not.toHaveBeenCalled();
        expect(settings).not.toHaveBeenCalled();
    });

    it("sends the key, the model and the Sentence with its Holes marked", async () => {
        const t = setup(async () => explanation("einem", "Kind"));
        await t.explain(SENTENCE);

        expect(t.fetch).toHaveBeenCalledOnce();
        const [url, init] = t.fetch.mock.calls[0];
        expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer sk-test");
        expect(t.body().model).toBe("some/model");
        expect(t.body().messages[0].content).toContain('"Er hilft [[einem]] [[Kind]]"');
    });

    it("asks for the entry list as a strict JSON Schema", async () => {
        const t = setup(async () => explanation("einem", "Kind"));
        await t.explain(SENTENCE);

        const { type, json_schema } = t.body().response_format;
        expect(type).toBe("json_schema");
        expect(json_schema.strict).toBe(true);
        expect(json_schema.schema.required).toEqual(["entries"]);
        expect(json_schema.schema.additionalProperties).toBe(false);
        const items = json_schema.schema.properties.entries.items;
        expect(items.required).toEqual(["word", "casus", "genus", "numerus", "details"]);
        expect(items.additionalProperties).toBe(false);
    });

    it("returns one entry per Hole, named by the Hole's own word", async () => {
        // The model may name a word differently; the Hole's `full` is shown.
        const t = setup(async () => explanation("ein-em", "das Kind"));
        expect(await t.explain(SENTENCE)).toEqual([entry("einem"), entry("Kind")]);
    });

    it("returns nothing for a Sentence with no Holes, without a request", async () => {
        const t = setup(async () => explanation());
        expect(await t.explain(["Guten", "Morgen"])).toEqual([]);
        expect(t.fetch).not.toHaveBeenCalled();
    });

    it.each([
        ["a body that is not JSON", () => new Response("<html>", { status: 200 })],
        ["a body without content", () => new Response(JSON.stringify({ choices: [] }), { status: 200 })],
        ["content that is not JSON", () => completion("Gern!")],
        ["content that fails the schema", () => completion(JSON.stringify({ entries: [{ word: "einem" }, entry("Kind")] }))],
        ["too few entries", () => explanation("einem")],
        ["too many entries", () => explanation("einem", "Kind", "hilft")],
    ])("is malformed for %s", async (_name, response) => {
        const t = setup(async () => response());
        expect((await errorOf(t.explain(SENTENCE))).kind).toBe("malformed");
    });

    it("is http for a non-200 status, with the status and OpenRouter's message", async () => {
        const t = setup(
            async () =>
                new Response(JSON.stringify({ error: { code: 401, message: "No auth credentials found" } }), {
                    status: 401,
                }),
        );
        const error = await errorOf(t.explain(SENTENCE));
        expect(error.kind).toBe("http");
        expect(error.status).toBe(401);
        expect(error.message).toContain("401");
        expect(error.message).toContain("No auth credentials found");
    });

    it("is http for a non-200 status whose body has no message", async () => {
        const t = setup(async () => new Response("Bad Gateway", { status: 502 }));
        const error = await errorOf(t.explain(SENTENCE));
        expect(error.kind).toBe("http");
        expect(error.status).toBe(502);
    });

    it.each([
        ["an empty key", ""],
        ["a blank key", "   "],
    ])("is no-key for %s, without a request", async (_name, apiKey) => {
        const t = setup(async () => explanation("einem", "Kind"), { ...SETTINGS, apiKey });
        const error = await errorOf(t.explain(SENTENCE));
        expect(error.kind).toBe("no-key");
        expect(error.message).toContain("Settings");
        expect(t.fetch).not.toHaveBeenCalled();
    });

    it("is network when fetch rejects", async () => {
        const t = setup(async () => {
            throw new TypeError("Failed to fetch");
        });
        expect((await errorOf(t.explain(SENTENCE))).kind).toBe("network");
    });

    it("is network when the request times out", async () => {
        // The request carries a timeout signal; this is what fetch does when it fires.
        const t = setup(async (_url, init) => {
            expect(init?.signal).toBeInstanceOf(AbortSignal);
            throw new DOMException("The operation timed out.", "TimeoutError");
        });
        const error = await errorOf(t.explain(SENTENCE));
        expect(error.kind).toBe("network");
        expect(error.message).toContain("timed out");
    });

    it("is network when the request times out while the body arrives", async () => {
        const t = setup(async () => {
            const response = new Response("", { status: 200 });
            response.text = async () => {
                throw new DOMException("The operation timed out.", "TimeoutError");
            };
            return response;
        });
        const error = await errorOf(t.explain(SENTENCE));
        expect(error.kind).toBe("network");
        expect(error.message).toContain("timed out");
    });

    it("uses a setting changed between two calls", async () => {
        const t = setup(async () => explanation("einem", "Kind"));
        await t.explain(SENTENCE);
        t.settings.apiKey = "sk-other";
        t.settings.model = "other/model";
        await t.explain(SENTENCE);

        expect(new Headers(t.fetch.mock.calls[1][1]?.headers).get("Authorization")).toBe("Bearer sk-other");
        expect(t.body(1).model).toBe("other/model");
    });
});

describe("loadExplainer", () => {
    it.each([
        ["an empty key", ""],
        ["a blank key", "   "],
    ])("is null for %s", async (_name, apiKey) => {
        const fetch = vi.fn<Fetch>();
        expect(await loadExplainer({ fetch, settings: async () => ({ ...SETTINGS, apiKey }) })).toBeNull();
        expect(fetch).not.toHaveBeenCalled();
    });

    it("is a working explainer when a key is set", async () => {
        const fetch = vi.fn<Fetch>(async () => explanation("einem", "Kind"));
        const explain = await loadExplainer({ fetch, settings: async () => SETTINGS });
        expect(await explain?.(SENTENCE)).toEqual([entry("einem"), entry("Kind")]);
        expect(fetch).toHaveBeenCalledOnce();
    });
});
