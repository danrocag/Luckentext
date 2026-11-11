import { describe, expect, it } from "vitest";
import { type KeyPress, commandFor, isMac, shortcutKeys } from "$lib/shortcuts";

const press = (key: string, held: Partial<KeyPress> = {}): KeyPress => ({
    key,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    isComposing: false,
    ...held,
});

describe("commandFor", () => {
    it.each([
        ["Enter submits", press("Enter"), "submit"],
        ["⌘ R resets", press("r", { metaKey: true }), "reset"],
        ["⌘ R with caps lock resets", press("R", { metaKey: true }), "reset"],
        ["⌘ Enter asks for a new Sentence", press("Enter", { metaKey: true }), "newSentence"],
        ["⌘ E explains", press("e", { metaKey: true }), "explain"],
        ["⌘ E with caps lock explains", press("E", { metaKey: true }), "explain"],
    ] as const)("on a Mac, %s", (_name, keys, command) => {
        expect(commandFor(keys, true)).toBe(command);
    });

    it("uses Ctrl rather than ⌘ elsewhere", () => {
        expect(commandFor(press("Enter", { ctrlKey: true }), false)).toBe("newSentence");
        expect(commandFor(press("e", { ctrlKey: true }), false)).toBe("explain");
        expect(commandFor(press("r", { ctrlKey: true }), false)).toBe("reset");
        expect(commandFor(press("Enter", { metaKey: true }), false)).toBeNull();
        expect(commandFor(press("Enter", { ctrlKey: true }), true)).toBeNull();
    });

    it("leaves typing alone", () => {
        expect(commandFor(press("e"), true)).toBeNull();
        expect(commandFor(press("r"), true)).toBeNull();
        expect(commandFor(press("R"), false)).toBeNull();
        expect(commandFor(press("m"), false)).toBeNull();
        expect(commandFor(press("Escape"), true)).toBeNull();
        expect(commandFor(press("Enter", { isComposing: true }), true)).toBeNull();
    });

    it("ignores other modifier combinations", () => {
        expect(commandFor(press("Enter", { shiftKey: true }), true)).toBeNull();
        expect(commandFor(press("Enter", { altKey: true }), true)).toBeNull();
        expect(commandFor(press("r", { metaKey: true, shiftKey: true }), true)).toBeNull();
        expect(commandFor(press("e", { metaKey: true, ctrlKey: true }), true)).toBeNull();
    });
});

describe("shortcutKeys", () => {
    it("names the modifier for the platform", () => {
        expect(shortcutKeys(true).newSentence).toEqual(["⌘", "↵"]);
        expect(shortcutKeys(false).explain).toEqual(["Ctrl", "E"]);
        expect(shortcutKeys(true).reset).toEqual(["⌘", "R"]);
    });
});

describe("isMac", () => {
    it("recognises macOS and not Windows", () => {
        expect(isMac("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15")).toBe(true);
        expect(isMac("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")).toBe(false);
    });
});
