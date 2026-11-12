// The learner's settings: what the app needs to request an Explanation.

import { z } from "zod";

export const DEFAULT_MODEL = "anthropic/claude-haiku-5.5";

// Each field falls back on its own, so one bad field does not lose the other.
const SettingsSchema = z.object({
    apiKey: z.string().catch(""),
    model: z
        .string()
        .catch(DEFAULT_MODEL)
        .transform((model) => model.trim() || DEFAULT_MODEL),
});

export type Settings = z.infer<typeof SettingsSchema>;

/** The file seam under the settings: one text file. */
export type SettingsFile = {
    /** Rejects when the file is missing or cannot be read. */
    read(): Promise<string>;
    write(text: string): Promise<void>;
};

export type SettingsStore = {
    /** Never rejects: a missing, unreadable or invalid file loads as the defaults. */
    load(): Promise<Settings>;
    save(settings: Settings): Promise<void>;
};

export function createMemorySettingsFile(initial?: string): SettingsFile {
    let text = initial;
    return {
        async read() {
            if (text === undefined) throw new Error("No settings file");
            return text;
        },
        async write(next) {
            text = next;
        },
    };
}

function normalise(value: unknown): Settings {
    const parsed = SettingsSchema.safeParse(value);
    return parsed.success ? parsed.data : SettingsSchema.parse({});
}

/** Creating the store does no I/O. */
export function createSettingsStore(file: SettingsFile): SettingsStore {
    return {
        async load() {
            try {
                return normalise(JSON.parse(await file.read()));
            } catch {
                return normalise({});
            }
        },
        async save(settings) {
            const { apiKey, model } = normalise(settings);
            await file.write(JSON.stringify({ apiKey: apiKey.trim(), model }));
        },
    };
}
