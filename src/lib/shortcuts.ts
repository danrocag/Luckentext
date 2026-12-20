// The keys of a Practice session. This maps a key press to a command and
// knows nothing of the session's state: each command applies only in its
// phases, so one map serves both answering and graded.

/** A command of the Practice session, with its arguments. */
export type PracticeCommand =
    | { name: "submit" }
    | { name: "reset" }
    | { name: "newSentence" }
    | { name: "move"; step: 1 | -1 }
    | { name: "cycle"; step: 1 | -1 }
    | { name: "chooseNth"; n: number }
    | { name: "type"; letter: string }
    | { name: "erase" }
    | { name: "clearTyped" }
    | { name: "toggleExplanation" }
    | { name: "showAllExplanations" };

/** The commands that have a button. */
export type ButtonCommand = "submit" | "reset" | "newSentence" | "showAllExplanations";

export type KeyPress = Pick<KeyboardEvent, "key" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey" | "isComposing">;

/** The command a key press asks for, if any. "Mod" is ⌘ on a Mac and Ctrl elsewhere. */
export function commandFor(press: KeyPress, mac: boolean): PracticeCommand | null {
    // Composing text through an input method is typing, not a command.
    if (press.isComposing || press.altKey) return null;
    const modifier = mac ? press.metaKey && !press.ctrlKey : press.ctrlKey && !press.metaKey;
    const plain = !press.metaKey && !press.ctrlKey && !press.shiftKey;

    // A letter types with or without Shift: capitals match case-insensitively.
    if (!press.metaKey && !press.ctrlKey && /^\p{L}$/u.test(press.key)) {
        return { name: "type", letter: press.key };
    }

    if (modifier && !press.shiftKey) {
        if (press.key === "Enter") return { name: "newSentence" };
        if (press.key.toLowerCase() === "r") return { name: "reset" };
        if (press.key.toLowerCase() === "e") return { name: "showAllExplanations" };
        return null;
    }
    if (!plain) return null;
    switch (press.key) {
        case "Enter":
            return { name: "submit" };
        case "ArrowLeft":
            return { name: "move", step: -1 };
        case "ArrowRight":
            return { name: "move", step: 1 };
        case "ArrowUp":
            return { name: "cycle", step: -1 };
        case "ArrowDown":
            return { name: "cycle", step: 1 };
        case "Backspace":
            return { name: "erase" };
        case "Escape":
            return { name: "clearTyped" };
        case " ":
            return { name: "toggleExplanation" };
    }
    if (/^[1-9]$/.test(press.key)) return { name: "chooseNth", n: Number(press.key) };
    return null;
}

/** The keys of each command with a button, as shown on the button. */
export function shortcutKeys(mac: boolean): Record<ButtonCommand, string[]> {
    const modifier = mac ? "⌘" : "Ctrl";
    return {
        submit: ["↵"],
        reset: [modifier, "R"],
        newSentence: [modifier, "↵"],
        showAllExplanations: [modifier, "E"],
    };
}

export function isMac(userAgent: string): boolean {
    return /Mac|iPhone|iPad/.test(userAgent);
}
