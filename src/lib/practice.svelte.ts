// A Practice session: one learner working through Sentences one at a time.
// The whole practice flow lives here, behind the session's state and
// commands, so it runs under plain Vitest with no DOM. Sentence.svelte only
// renders the state and calls the commands.

import type { ArticleStore, SentenceRef } from "$lib/articles";
import { type Blank, type Sentence, type Verdict, blanksOf, gradeOf, typeAheadMatches } from "$lib/blanks";

/** `empty` means the store has no readable Article. */
export type PracticePhase = "loading" | "empty" | "answering" | "graded" | "failed";

/** The Sentence being practised, with the ref it was read from. */
export type PracticeSentence = { readonly ref: SentenceRef; readonly sentence: Sentence };

/** How one Blank's choice was graded. */
export type Grade = Verdict | "wrong";

export type PracticeSessionDeps = {
    store: Pick<ArticleStore, "randomSentence" | "getSentence" | "markCompleted">;
    /** Tells the learner that a store call failed. */
    report: (message: string) => void;
};

/**
 * Blanks are indexed by their position among the Blanks of `current`, not
 * among its pieces.
 *
 * Each command does nothing outside the phases listed for it. The async
 * commands resolve once their work has been applied or dropped. They never
 * reject: every failure goes to `report`.
 */
export type PracticeSession = {
    readonly phase: PracticePhase;
    /**
     * The Sentence being practised, or null when there is none. It stays while
     * the next one loads, so a failed load can return to it.
     */
    readonly current: PracticeSentence | null;
    /** Per Blank, the chosen Candidate form, or null when none is chosen. */
    readonly answers: readonly (string | null)[];
    /** Only while graded: per Blank, its grade. An unanswered Blank is wrong. */
    readonly grades: readonly Grade[] | null;
    /** True while graded with no Blank wrong. */
    readonly allCorrect: boolean;
    /** The Blank that choices go to. */
    readonly active: number;
    /** The Blanks whose Explanation is shown, in order. */
    readonly openExplanations: readonly number[];
    /**
     * The letters typed on the active Blank, empty when none. Cleared by every
     * command that moves, chooses by key, submits or starts over.
     */
    readonly typed: string;

    /** Loads the first Sentence, unless one was loaded already. Does nothing once the session has started. */
    start(): Promise<void>;
    /** Only while answering or graded, and only for a Blank of `current`. Clears `typed`. */
    activate(blank: number): void;
    /** Only while answering or graded. Moves the active Blank by `step`, staying put at either end. Clears `typed`. */
    move(step: 1 | -1): void;
    /** Only while answering, and only for one of the active Blank's Candidate forms. */
    choose(form: string): void;
    /**
     * Only while answering, and only for a number that has a Candidate form.
     * Chooses the active Blank's n-th Candidate form, counting from 1, then
     * moves on to the next Blank, if there is one. Clears `typed`.
     */
    chooseNth(n: number): void;
    /**
     * Only while answering. Changes the active Blank's choice to the next or
     * previous Candidate form, wrapping around. With no choice, 1 gives the
     * first and -1 the last. Clears `typed`.
     */
    cycle(step: 1 | -1): void;
    /**
     * Only while answering. Adds `letter` to `typed` and chooses the first
     * Candidate form, in file order, that starts or ends with them, ignoring
     * case. A letter that would leave no match is ignored. Never moves on.
     */
    type(letter: string): void;
    /**
     * Only while answering. Drops the last typed letter and chooses the first
     * match again; with nothing left typed, the choice stays.
     */
    erase(): void;
    /** Only while answering. Clears `typed`, keeping the choice. */
    clearTyped(): void;
    /**
     * Only while answering, even with Blanks unanswered. Opens the Explanation
     * of every wrong Blank and activates the first of them. Marks the Sentence
     * completed if no Blank is wrong.
     */
    submit(): Promise<void>;
    /** Only while graded. Opens the active Blank's Explanation, or closes it if open. */
    toggleExplanation(): void;
    /** Only while graded. Opens every Blank's Explanation. */
    showAllExplanations(): void;
    /** Only while answering or graded. Clears every answer, closes every Explanation and activates the first Blank. */
    reset(): void;
    /** In any phase. Only the latest call's response is applied. */
    newSentence(): Promise<void>;
};

/** Creating a session does no I/O. Call `start()` to load the first Sentence. */
export function createPracticeSession({ store, report }: PracticeSessionDeps): PracticeSession {
    let phase = $state<PracticePhase>("loading");
    // Replaced whole, never mutated: `current` keeps ref and Sentence together.
    let current = $state.raw<PracticeSentence | null>(null);
    let answers = $state.raw<(string | null)[]>([]);
    let active = $state(0);
    let openExplanations = $state.raw<number[]>([]);
    let typed = $state("");

    const blanks = $derived<Blank[]>(current === null ? [] : blanksOf(current.sentence));
    const grades = $derived<Grade[] | null>(
        phase === "graded" ? blanks.map((blank, b) => gradeOf(blank, answers[b])) : null,
    );
    const allCorrect = $derived(grades !== null && !grades.includes("wrong"));

    // Each load takes a fresh token, and a response is applied only while its
    // token is still the latest one.
    let loadToken = 0;
    let started = false;
    // The phase a failed load returns to while there is a Sentence to show.
    let resumePhase: "answering" | "graded" = "answering";

    const working = () => phase === "answering" || phase === "graded";

    /** Back to the start of answering `blanks`. */
    function clear() {
        answers = blanks.map(() => null);
        active = 0;
        openExplanations = [];
        typed = "";
        phase = "answering";
    }

    async function newSentence() {
        const token = ++loadToken;
        if (working()) resumePhase = phase as "answering" | "graded";
        phase = "loading";
        try {
            const ref = await store.randomSentence();
            if (token !== loadToken) return;
            if (ref === null) {
                current = null;
                answers = [];
                active = 0;
                openExplanations = [];
                phase = "empty";
                return;
            }
            const sentence = await store.getSentence(ref);
            if (token !== loadToken) return;
            current = { ref, sentence };
            clear();
        } catch (error) {
            if (token !== loadToken) return;
            report(messageOf(error));
            phase = current === null ? "failed" : resumePhase;
        }
    }

    async function start() {
        if (started) return;
        started = true;
        // A Sentence loaded before the start is kept.
        if (loadToken === 0) await newSentence();
    }

    function activate(blank: number) {
        if (!working() || !Number.isInteger(blank) || blank < 0 || blank >= blanks.length) return;
        active = blank;
        typed = "";
    }

    function move(step: 1 | -1) {
        activate(Math.min(Math.max(active + step, 0), blanks.length - 1));
    }

    function choose(form: string) {
        if (phase !== "answering" || !blanks[active]?.candidates.includes(form)) return;
        answers = answers.with(active, form);
    }

    function chooseNth(n: number) {
        if (phase !== "answering" || !Number.isInteger(n) || n < 1) return;
        const form = blanks[active]?.candidates[n - 1];
        if (form === undefined) return;
        choose(form);
        move(1);
    }

    function cycle(step: 1 | -1) {
        if (phase !== "answering") return;
        const { candidates } = blanks[active];
        const chosen = answers[active];
        const at = chosen === null ? (step > 0 ? -1 : 0) : candidates.indexOf(chosen);
        choose(candidates[(at + step + candidates.length) % candidates.length]);
        typed = "";
    }

    function type(letter: string) {
        if (phase !== "answering") return;
        const [first] = typeAheadMatches(blanks[active], typed + letter);
        if (first === undefined) return;
        typed += letter;
        choose(first);
    }

    function erase() {
        if (phase !== "answering" || typed === "") return;
        typed = typed.slice(0, -1);
        if (typed !== "") choose(typeAheadMatches(blanks[active], typed)[0]);
    }

    function clearTyped() {
        if (phase !== "answering") return;
        typed = "";
    }

    async function submit() {
        if (phase !== "answering" || current === null) return;
        phase = "graded";
        typed = "";
        const wrong = (grades ?? []).flatMap((grade, b) => (grade === "wrong" ? [b] : []));
        openExplanations = wrong;
        if (wrong.length > 0) {
            active = wrong[0];
            return;
        }
        try {
            await store.markCompleted(current.ref);
        } catch (error) {
            report(messageOf(error));
        }
    }

    function toggleExplanation() {
        if (phase !== "graded") return;
        openExplanations = openExplanations.includes(active)
            ? openExplanations.filter((b) => b !== active)
            : [...openExplanations, active].sort((a, b) => a - b);
    }

    function showAllExplanations() {
        if (phase !== "graded") return;
        openExplanations = blanks.map((_, b) => b);
    }

    function reset() {
        if (!working()) return;
        clear();
    }

    return {
        get phase() {
            return phase;
        },
        get current() {
            return current;
        },
        get answers() {
            return answers;
        },
        get grades() {
            return grades;
        },
        get allCorrect() {
            return allCorrect;
        },
        get active() {
            return active;
        },
        get openExplanations() {
            return openExplanations;
        },
        get typed() {
            return typed;
        },
        start,
        activate,
        move,
        choose,
        chooseNth,
        cycle,
        type,
        erase,
        clearTyped,
        toggleExplanation,
        showAllExplanations,
        submit,
        reset,
        newSentence,
    };
}

/** What the learner is told about a failure. */
function messageOf(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    return "Something went wrong.";
}
