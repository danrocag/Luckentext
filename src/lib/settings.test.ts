import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, createMemorySettingsFile, createSettingsStore } from "$lib/settings";

const DEFAULTS = { apiKey: "", model: DEFAULT_MODEL };

describe("Settings", () => {
    it("loads the defaults when there is no file", async () => {
        const settings = createSettingsStore(createMemorySettingsFile());
        expect(await settings.load()).toEqual({ apiKey: "", model: "anthropic/claude-haiku-5.5" });
    });

    it("loads back a saved value", async () => {
        const file = createMemorySettingsFile();
        await createSettingsStore(file).save({ apiKey: "sk-test", model: "some/model" });
        // A second store over the same file stands for an app restart.
        expect(await createSettingsStore(file).load()).toEqual({ apiKey: "sk-test", model: "some/model" });
    });

    it("trims the key on save", async () => {
        const settings = createSettingsStore(createMemorySettingsFile());
        await settings.save({ apiKey: "  sk-test \n", model: "some/model" });
        expect((await settings.load()).apiKey).toBe("sk-test");
    });

    it.each([
        ["an empty model", { apiKey: "sk-test", model: "" }],
        ["a blank model", { apiKey: "sk-test", model: "   " }],
        ["a missing model", { apiKey: "sk-test" }],
        ["a non-string model", { apiKey: "sk-test", model: 4 }],
    ])("loads the default model for %s", async (_name, stored) => {
        const settings = createSettingsStore(createMemorySettingsFile(JSON.stringify(stored)));
        expect(await settings.load()).toEqual({ apiKey: "sk-test", model: DEFAULT_MODEL });
    });

    it("falls back field by field for an invalid file", async () => {
        const settings = createSettingsStore(
            createMemorySettingsFile(JSON.stringify({ apiKey: 12, model: "some/model" })),
        );
        expect(await settings.load()).toEqual({ apiKey: "", model: "some/model" });
    });

    it.each([
        ["text that is not JSON", "{"],
        ["JSON that is not an object", "[1]"],
        ["null", "null"],
    ])("loads the defaults for %s", async (_name, text) => {
        const settings = createSettingsStore(createMemorySettingsFile(text));
        expect(await settings.load()).toEqual(DEFAULTS);
    });
});
