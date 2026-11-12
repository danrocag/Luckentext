// A Practice session: one learner working through Sentences one at a time.
// The whole practice flow lives here, behind the session's state and
// commands, so it runs under plain Vitest with no DOM. Sentence.svelte only
// renders the state and calls the commands.

import type { ArticleStore, SentenceRef } from "$lib/articles";
import type { Explain, ExplanationEntry } from "$lib/explain";
import { isCorrectAnswer, type Word } from "$lib/words";

/** `empty` means the store has no readable Article. */
export type PracticePhase = "loading" | "empty" | "answering" | "graded" | "failed";

/** The Sentence being practised, with the ref it was read from. */
export type PracticeSentence = { readonly ref: SentenceRef; readonly words: Word[] };

export type ExplanationState =
    | { status: "none" }
    | { status: "loading" }
    | { status: "loaded"; entries: ExplanationEntry[] };

export type PracticeSessionDeps = {
    store: Pick<ArticleStore, "randomSentence" | "getSentence" | "markCompleted">;
    /**
     * Resolves to the function that explains a Sentence, or to null when no
     * Explanation can be requested. Called once, by `start()`.
     */
    explainer: () => Promise<Explain | null>;
    /** Tells the learner that something failed. */
    report: (message: string) => void;
};

/**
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
    /** The learner's answer to each Hole, keyed by the Hole's index in `current.words`. */
    readonly answers: Readonly<Record<number, string>>;
    /** Only while graded: one grade per word of `current`, null for a plain word. */
    readonly grades: readonly (boolean | null)[] | null;
    /** True while graded with every Hole correct. */
    readonly allCorrect: boolean;
    readonly explanation: ExplanationState;
    /** False until `start()` has found something to request Explanations from. */
    readonly canExplain: boolean;

    /** Loads the explainer and, unless one was loaded already, the first Sentence. Does nothing once the session has started. */
    start(): Promise<void>;
    /** Only while answering, and only for a Hole of `current`. */
    setAnswer(index: number, text: string): void;
    /** Only while answering. Marks the Sentence completed if every Hole is correct. */
    submit(): Promise<void>;
    /** Only while answering or graded. Blanks every answer and keeps the explanation. */
    reset(): void;
    /** In any phase. Discards the explanation, and only the latest call's response is applied. */
    newSentence(): Promise<void>;
    /** Only while answering or graded, while `canExplain`, and only when there is no explanation yet. */
    explain(): Promise<void>;
};

/** Creating a session does no I/O. Call `start()` to load the first Sentence. */
export function createPracticeSession({
    store,
    explainer,
    report,
}: PracticeSessionDeps): PracticeSession {
    let phase = $state<PracticePhase>("loading");
    // Replaced whole, never mutated: `current` keeps ref and words together.
    let current = $state.raw<PracticeSentence | null>(null);
    let answers = $state.raw<Record<number, string>>({});
    let explanation = $state.raw<ExplanationState>({ status: "none" });
    // Null until the explainer resolves, and for good if it resolves to null.
    let explainWords = $state.raw<Explain | null>(null);

    const grades = $derived(
        phase === "graded" && current !== null ? grade(current.words, answers) : null,
    );
    const allCorrect = $derived(grades !== null && grades.every((correct) => correct !== false));

    // Each load and each explanation request takes a fresh token, and a
    // response is applied only while its token is still the latest one.
    let loadToken = 0;
    let explanationToken = 0;
    let started = false;
    // The phase a failed load returns to while there is a Sentence to show.
    let resumePhase: "answering" | "graded" = "answering";

    function discardExplanation() {
        explanationToken++;
        explanation = { status: "none" };
    }

    async function newSentence() {
        const token = ++loadToken;
        discardExplanation();
        if (phase === "answering" || phase === "graded") resumePhase = phase;
        phase = "loading";
        try {
            const ref = await store.randomSentence();
            if (token !== loadToken) return;
            if (ref === null) {
                current = null;
                answers = {};
                phase = "empty";
                return;
            }
            const words = await store.getSentence(ref);
            if (token !== loadToken) return;
            current = { ref, words };
            answers = blankAnswers(words);
            phase = "answering";
        } catch (error) {
            if (token !== loadToken) return;
            report(messageOf(error));
            phase = current === null ? "failed" : resumePhase;
        }
    }

    async function resolveExplainer() {
        try {
            explainWords = await explainer();
        } catch (error) {
            report(messageOf(error));
        }
    }

    async function start() {
        if (started) return;
        started = true;
        // A Sentence loaded before the start is kept.
        await Promise.all([loadToken === 0 ? newSentence() : undefined, resolveExplainer()]);
    }

    function setAnswer(index: number, text: string) {
        if (phase !== "answering" || !Object.hasOwn(answers, index)) return;
        answers = { ...answers, [index]: text };
    }

    async function submit() {
        if (phase !== "answering" || current === null) return;
        phase = "graded";
        if (!allCorrect) return;
        try {
            await store.markCompleted(current.ref);
        } catch (error) {
            report(messageOf(error));
        }
    }

    function reset() {
        if ((phase !== "answering" && phase !== "graded") || current === null) return;
        answers = blankAnswers(current.words);
        phase = "answering";
    }

    async function explain() {
        if ((phase !== "answering" && phase !== "graded") || current === null) return;
        if (explanation.status !== "none" || explainWords === null) return;
        const token = ++explanationToken;
        explanation = { status: "loading" };
        try {
            const entries = await explainWords(current.words);
            if (token === explanationToken) explanation = { status: "loaded", entries };
        } catch (error) {
            if (token !== explanationToken) return;
            explanation = { status: "none" };
            report(messageOf(error));
        }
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
        get explanation() {
            return explanation;
        },
        get canExplain() {
            return explainWords !== null;
        },
        start,
        setAnswer,
        submit,
        reset,
        newSentence,
        explain,
    };
}

/** One blank answer per Hole, keyed by the Hole's index in `words`. */
function blankAnswers(words: Word[]): Record<number, string> {
    const answers: Record<number, string> = {};
    words.forEach((word, index) => {
        if (typeof word !== "string") answers[index] = "";
    });
    return answers;
}

function grade(words: Word[], answers: Readonly<Record<number, string>>): (boolean | null)[] {
    return words.map((word, index) =>
        typeof word === "string" ? null : isCorrectAnswer(word, answers[index]),
    );
}

/** What the learner is told about a failure. */
function messageOf(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    return "Something went wrong.";
}
