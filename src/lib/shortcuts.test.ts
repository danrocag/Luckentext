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

/** The press with the platform's modifier: ⌘ on a Mac, Ctrl elsewhere. */
const mod = (key: string, mac: boolean) => press(key, mac ? { metaKey: true } : { ctrlKey: true });

describe("commandFor", () => {
    describe.each([
        ["on a Mac", true],
        ["elsewhere", false],
    ])("%s", (_platform, mac) => {
        it.each([
            ["Enter submits", press("Enter"), { name: "submit" }],
            ["Mod Enter asks for a new Sentence", mod("Enter", mac), { name: "newSentence" }],
            ["Mod R resets", mod("r", mac), { name: "reset" }],
            ["Mod R with caps lock resets", mod("R", mac), { name: "reset" }],
            ["Mod E shows all Explanations", mod("e", mac), { name: "showAllExplanations" }],
            ["Mod E with caps lock shows all Explanations", mod("E", mac), { name: "showAllExplanations" }],
            ["Space toggles an Explanation", press(" "), { name: "toggleExplanation" }],
            ["← moves left", press("ArrowLeft"), { name: "move", step: -1 }],
            ["→ moves right", press("ArrowRight"), { name: "move", step: 1 }],
            ["↑ cycles up", press("ArrowUp"), { name: "cycle", step: -1 }],
            ["↓ cycles down", press("ArrowDown"), { name: "cycle", step: 1 }],
            ["1 chooses the first form", press("1"), { name: "chooseNth", n: 1 }],
            ["9 chooses the ninth form", press("9"), { name: "chooseNth", n: 9 }],
            ["a letter types", press("m"), { name: "type", letter: "m" }],
            ["Shift and a letter types the capital", press("M", { shiftKey: true }), { name: "type", letter: "M" }],
            ["an umlaut types", press("ä"), { name: "type", letter: "ä" }],
            ["Shift and an umlaut types the capital", press("Ü", { shiftKey: true }), { name: "type", letter: "Ü" }],
            ["ß types", press("ß"), { name: "type", letter: "ß" }],
            ["Backspace erases", press("Backspace"), { name: "erase" }],
            ["Escape clears the typed letters", press("Escape"), { name: "clearTyped" }],
        ] as const)("%s", (_name, keys, command) => {
            expect(commandFor(keys, mac)).toEqual(command);
        });

        it("ignores Mod with a letter other than R, and keys that are not single letters", () => {
            expect(commandFor(mod("m", mac), mac)).toBeNull();
            expect(commandFor(mod("Backspace", mac), mac)).toBeNull();
            expect(commandFor(press("Tab"), mac)).toBeNull();
            expect(commandFor(press("F1"), mac)).toBeNull();
            expect(commandFor(press("-"), mac)).toBeNull();
            expect(commandFor(press(" ", { shiftKey: true }), mac)).toBeNull();
        });

        it("ignores 0 and modified arrows and digits", () => {
            expect(commandFor(press("0"), mac)).toBeNull();
            expect(commandFor(mod("ArrowLeft", mac), mac)).toBeNull();
            expect(commandFor(mod("1", mac), mac)).toBeNull();
            expect(commandFor(press("ArrowDown", { shiftKey: true }), mac)).toBeNull();
        });
    });

    it("uses only the platform's modifier", () => {
        expect(commandFor(press("Enter", { metaKey: true }), false)).toBeNull();
        expect(commandFor(press("Enter", { ctrlKey: true }), true)).toBeNull();
        expect(commandFor(press("r", { metaKey: true, ctrlKey: true }), true)).toBeNull();
    });

    it("ignores presses with Alt and composing presses", () => {
        expect(commandFor(press("Enter", { altKey: true }), true)).toBeNull();
        expect(commandFor(press("ArrowRight", { altKey: true }), false)).toBeNull();
        expect(commandFor(press("1", { altKey: true }), true)).toBeNull();
        expect(commandFor(press("m", { altKey: true }), false)).toBeNull();
        expect(commandFor(press("µ", { altKey: true }), true)).toBeNull();
        expect(commandFor(press("e", { isComposing: true }), true)).toBeNull();
        expect(commandFor(press(" ", { isComposing: true }), true)).toBeNull();
        expect(commandFor(press("e", { metaKey: true, altKey: true }), true)).toBeNull();
        expect(commandFor(press("Enter", { isComposing: true }), true)).toBeNull();
        expect(commandFor(press("ArrowDown", { isComposing: true }), false)).toBeNull();
    });

    it("ignores Shift Enter and Shift Mod R", () => {
        expect(commandFor(press("Enter", { shiftKey: true }), true)).toBeNull();
        expect(commandFor(press("r", { metaKey: true, shiftKey: true }), true)).toBeNull();
        expect(commandFor(press("e", { ctrlKey: true, shiftKey: true }), false)).toBeNull();
        expect(commandFor(press(" ", { metaKey: true }), true)).toBeNull();
    });
});

describe("shortcutKeys", () => {
    it("names the modifier for the platform", () => {
        expect(shortcutKeys(true).newSentence).toEqual(["⌘", "↵"]);
        expect(shortcutKeys(false).reset).toEqual(["Ctrl", "R"]);
        expect(shortcutKeys(true).submit).toEqual(["↵"]);
        expect(shortcutKeys(false).showAllExplanations).toEqual(["Ctrl", "E"]);
    });
});

describe("isMac", () => {
    it("recognises macOS and not Windows", () => {
        expect(isMac("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15")).toBe(true);
        expect(isMac("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")).toBe(false);
    });
});
