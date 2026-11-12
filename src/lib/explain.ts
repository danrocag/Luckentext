// Explanations: for each Hole of a Sentence, its Casus, Genus and Numerus,
// and why that Casus applies. They are requested from a language model.

import { z } from "zod";
import type { Settings } from "$lib/settings";
import type { Hole, Word } from "$lib/words";

// The single source of the JSON Schema sent with the request, the check on
// the response, and the ExplanationEntry type.
const EntrySchema = z.object({
    word: z.string().describe("Word whose declination is being explained"),
    casus: z.string().describe("Casus of the given word"),
    genus: z.string().describe("Genus of the given word"),
    numerus: z.string().describe("Numerus of the given word"),
    details: z.string().describe("Details on how the casus is determined."),
});

const ExplanationSchema = z.object({ entries: z.array(EntrySchema) });

export type ExplanationEntry = z.infer<typeof EntrySchema>;

export type ExplanationErrorKind = "no-key" | "network" | "http" | "malformed";

export class ExplanationError extends Error {
    readonly kind: ExplanationErrorKind;
    /** The HTTP status, only for `http`. */
    readonly status?: number;

    constructor(kind: ExplanationErrorKind, message: string, status?: number) {
        super(message);
        this.name = "ExplanationError";
        this.kind = kind;
        this.status = status;
    }
}

export type Explain = (words: Word[]) => Promise<ExplanationEntry[]>;

export type ExplainerDeps = {
    fetch: typeof fetch;
    /** The current settings. Called on every request, so a saved change applies to the next one. */
    settings: () => Promise<Settings>;
};

const TIMEOUT_MS = 30_000;

function prompt(sentence: Word[]): string {
    const joined = sentence.map((word) => (typeof word === "string" ? word : `[[${word.full}]]`)).join(" ");
    return `The last sentence of this message, enclosed in quotes, is a German sentence with certain words enclosed in double square parentheses[[]]: for each of them, give the Casus, Genus and Numerus, and explain how to determine the Casus in the specific case. Give exactly one entry per marked word, in order of appearance. The explanation should be as concise as possible. Answer in German.
    "${joined}"`;
}

function jsonSchema(): Record<string, unknown> {
    // OpenRouter's strict mode wants every property required and no additional
    // ones, which is what zod generates. The dialect marker is not part of it.
    const { $schema: _dialect, ...schema } = z.toJSONSchema(ExplanationSchema);
    return schema;
}

/**
 * Everything specific to OpenRouter. A second source would be a second
 * object like this one, plus a setting to choose between them.
 */
const openRouter = {
    url: "https://openrouter.ai/api/v1/chat/completions",

    request(settings: Settings, content: string, schema: Record<string, unknown>): RequestInit {
        return {
            method: "POST",
            headers: {
                Authorization: `Bearer ${settings.apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                model: settings.model,
                messages: [{ role: "user", content }],
                response_format: {
                    type: "json_schema",
                    json_schema: { name: "declination_explanation", strict: true, schema },
                },
                reasoning: { effort: "none" },
            }),
        };
    },

    /** The model's answer inside a successful response body. */
    content(body: unknown): unknown {
        return (body as { choices?: { message?: { content?: unknown } }[] } | null)?.choices?.[0]?.message
            ?.content;
    },

    /** The message inside an error response body, if it has one. */
    errorMessage(body: unknown): string | undefined {
        const message = (body as { error?: { message?: unknown } } | null)?.error?.message;
        return typeof message === "string" ? message : undefined;
    },
};

function hasKey(settings: Settings): boolean {
    return settings.apiKey.trim() !== "";
}

const malformed = () =>
    new ExplanationError("malformed", "The explanation could not be read. Try again.");

/** Creating the explainer does no I/O. It rejects only with an ExplanationError. */
export function createExplainer({ fetch, settings }: ExplainerDeps): Explain {
    return async (words) => {
        const holes = words.filter((word): word is Hole => typeof word !== "string");
        if (holes.length === 0) return [];

        const current = await settings();
        if (!hasKey(current)) {
            throw new ExplanationError("no-key", "Add an OpenRouter API key in Settings to get explanations.");
        }

        // The timeout covers the body too, so the body is read here.
        let response: Response;
        let text: string;
        try {
            response = await fetch(openRouter.url, {
                ...openRouter.request(current, prompt(words), jsonSchema()),
                signal: AbortSignal.timeout(TIMEOUT_MS),
            });
            text = await response.text();
        } catch (error) {
            const timedOut = error instanceof DOMException && error.name === "TimeoutError";
            throw new ExplanationError(
                "network",
                timedOut
                    ? "The explanation request timed out. Try again."
                    : "The explanation request could not be sent. Check your connection.",
            );
        }

        let body: unknown;
        try {
            body = JSON.parse(text);
        } catch {
            body = undefined;
        }

        if (response.status !== 200) {
            const detail = openRouter.errorMessage(body);
            throw new ExplanationError(
                "http",
                `The explanation request failed with status ${response.status}${detail ? `: ${detail}` : "."}`,
                response.status,
            );
        }

        const content = openRouter.content(body);
        if (typeof content !== "string") throw malformed();
        let json: unknown;
        try {
            json = JSON.parse(content);
        } catch {
            throw malformed();
        }
        const parsed = ExplanationSchema.safeParse(json);
        if (!parsed.success || parsed.data.entries.length !== holes.length) throw malformed();

        // Entries are matched to Holes by position, and show the Hole's own word.
        return parsed.data.entries.map((entry, i) => ({ ...entry, word: holes[i].full }));
    };
}

/**
 * The explainer, or null when no Explanation can be requested because no API
 * key is set. Reads the settings once to decide.
 */
export async function loadExplainer(deps: ExplainerDeps): Promise<Explain | null> {
    return hasKey(await deps.settings()) ? createExplainer(deps) : null;
}
