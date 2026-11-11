// Keyboard shortcuts for a Practice session. Every shortcut works while an
// answer is being typed: those that would clash with typing need a modifier.

export type PracticeCommand = "submit" | "reset" | "newSentence" | "explain";

export type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "isComposing">;

/** The practice command a key press asks for, if any. On a Mac the modifier is ⌘, elsewhere Ctrl. */
export function commandFor(press: KeyPress, mac: boolean): PracticeCommand | null {
    // Composing text through an input method is typing, not a shortcut.
    if (press.isComposing || press.altKey || press.shiftKey) return null;
    const modifier = mac ? press.metaKey && !press.ctrlKey : press.ctrlKey && !press.metaKey;
    const plain = !press.metaKey && !press.ctrlKey;

    if (press.key === "Enter") return modifier ? "newSentence" : plain ? "submit" : null;
    if (!modifier) return null;
    const letter = press.key.toLowerCase();
    if (letter === "r") return "reset";
    if (letter === "e") return "explain";
    return null;
}

/** The keys of each shortcut, as shown on its button. */
export function shortcutKeys(mac: boolean): Record<PracticeCommand, string[]> {
    const modifier = mac ? "⌘" : "Ctrl";
    return {
        submit: ["↵"],
        reset: [modifier, "R"],
        newSentence: [modifier, "↵"],
        explain: [modifier, "E"],
    };
}

export function isMac(userAgent: string): boolean {
    return /Mac|iPhone|iPad/.test(userAgent);
}
