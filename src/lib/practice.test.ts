import { describe, expect, it, vi } from "vitest";
import { type SentenceRef, createArticleStore, createMemoryArticleFiles } from "$lib/articles";
import { type Explain, type ExplanationEntry, ExplanationError } from "$lib/explain";
import { type PracticeSessionDeps, createPracticeSession } from "$lib/practice.svelte.js";
import type { Hole, Word } from "$lib/words";

const hole = (full: string, prefix: string): Hole => ({ full, prefix });

/** The Sentences of the one Article every test practises, in order. */
const SENTENCES = {
    dem: ["Ich", "helfe", hole("dem", "de"), "Mann"],
    ein: ["Das", "ist", hole("ein", "ein"), "Hund"],
    kind: ["Er", "hilft", hole("einem", "ein"), hole("Kind", "Kind")],
    plain: ["Guten", "Morgen"],
} satisfies Record<string, Word[]>;

type Name = keyof typeof SENTENCES;
const NAMES = Object.keys(SENTENCES) as Name[];

const ENTRIES: ExplanationEntry[] = [
    { word: "dem", casus: "Dativ", genus: "Maskulinum", numerus: "Singular", details: "helfen regiert den Dativ." },
];

/** The store's message for a Sentence it can no longer read. */
const STALE = "This sentence is no longer available. Try a new sentence.";

/** Lets every pending promise callback run, so the session has finished reacting. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * Wraps `fn` so that no call reaches it until the test releases or fails that
 * call, letting each test choose the order in which responses arrive.
 */
function held<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
    const calls: { args: A; release(): Promise<void>; fail(error: unknown): Promise<void> }[] = [];
    const wrapper = (...args: A) =>
        new Promise<R>((resolve, reject) => {
            calls.push({
                args,
                async release() {
                    fn(...args).then(resolve, reject);
                    await settle();
                },
                async fail(error) {
                    reject(error);
                    await settle();
                },
            });
        });
    return Object.assign(wrapper, { calls });
}

type Overrides = Partial<PracticeSessionDeps["store"]> &
    Partial<Pick<PracticeSessionDeps, "explainer">> & {
        /** The explain function the session's explainer resolves to. */
        explain?: Explain;
    };

/**
 * The real store over memory files, holding one Article with every Sentence
 * above. Each Sentence the store picks at random is the next one in `picks`.
 */
async function setup(...picks: Name[]) {
    // Each pick rolls for the Article, then for the Sentence within it.
    const rolls = picks.flatMap((name) => [0, (NAMES.indexOf(name) + 0.5) / NAMES.length]);
    const files = createMemoryArticleFiles();
    const store = createArticleStore(files, () => rolls.shift() ?? 0);
    const article = await store.addArticle({
        title: "Übungen",
        origin: "Test",
        content: NAMES.map((name) => ({ sentence: SENTENCES[name] })),
    });
    vi.spyOn(store, "randomSentence");
    vi.spyOn(store, "markCompleted");
    const explain = vi.fn(async (_words: Word[]) => ENTRIES);
    const report = vi.fn<(message: string) => void>();

    return {
        store,
        explain,
        report,
        refOf: (name: Name): SentenceRef => ({ article, index: NAMES.indexOf(name) }),
        /** Damages every Article file, so the store can no longer read any of them. */
        async damage() {
            for (const name of await files.list()) await files.write(name, "{");
        },
        session({ explain: explainWords = explain, explainer, ...storeMethods }: Overrides = {}) {
            return createPracticeSession({
                store: { ...store, ...storeMethods },
                explainer: explainer ?? (async () => explainWords),
                report,
            });
        },
    };
}

describe("Practice session", () => {
    describe("starting", () => {
        it("does no I/O until started", async () => {
            const t = await setup("dem");
            const session = t.session();
            expect(t.store.randomSentence).not.toHaveBeenCalled();
            expect(session.phase).toBe("loading");
            expect(session.current).toBeNull();

            await session.start();
            expect(session.phase).toBe("answering");
            expect(session.current).toEqual({ ref: t.refOf("dem"), words: SENTENCES.dem });
        });

        it("starts only once", async () => {
            const t = await setup("dem", "ein");
            const session = t.session();
            await session.start();
            await session.start();
            expect(t.store.randomSentence).toHaveBeenCalledOnce();
            expect(session.current?.ref).toEqual(t.refOf("dem"));
        });

        it("is empty when no Article can be read", async () => {
            const t = await setup();
            await t.damage();
            const session = t.session();
            await session.start();
            expect(session.phase).toBe("empty");
            expect(session.current).toBeNull();
            expect(t.report).not.toHaveBeenCalled();
        });
    });

    describe("answering and grading", () => {
        it("has no grades before a submit, even for a blank zero ending", async () => {
            const t = await setup("kind");
            const session = t.session();
            await session.start();
            expect(session.answers).toEqual({ 2: "", 3: "" });
            expect(session.grades).toBeNull();
            expect(session.allCorrect).toBe(false);
        });

        it("grades every Hole and leaves plain words ungraded", async () => {
            const t = await setup("kind");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "er");
            await session.submit();
            expect(session.phase).toBe("graded");
            expect(session.grades).toEqual([null, null, false, true]);
            expect(session.allCorrect).toBe(false);
            expect(t.store.markCompleted).not.toHaveBeenCalled();
        });

        it("marks the Sentence completed when every Hole is correct", async () => {
            const t = await setup("kind");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "em");
            await session.submit();
            expect(session.grades).toEqual([null, null, true, true]);
            expect(session.allCorrect).toBe(true);
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("kind"));
            expect((await t.store.listArticles()).articles[0].completed).toBe(1 / 4);
        });

        it("grades a blank answer as correct only for a zero-ending Hole", async () => {
            const t = await setup("ein", "dem");
            const session = t.session();
            await session.start();
            await session.submit();
            expect(session.grades).toEqual([null, null, true, null]);
            expect(session.allCorrect).toBe(true);

            await session.newSentence();
            await session.submit();
            expect(session.grades).toEqual([null, null, false, null]);
            expect(session.allCorrect).toBe(false);
        });

        it("completes a Sentence with no Holes on submit", async () => {
            const t = await setup("plain");
            const session = t.session();
            await session.start();
            expect(session.answers).toEqual({});
            await session.submit();
            expect(session.grades).toEqual([null, null]);
            expect(session.allCorrect).toBe(true);
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("plain"));
        });

        it("ignores answers to plain words and to indices outside the Sentence", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            for (const index of [0, 3, 4, -1, 2.5]) session.setAnswer(index, "m");
            expect(session.answers).toEqual({ 2: "" });
        });
    });

    describe("submitting again", () => {
        it("keeps the grades of the first submit", async () => {
            // A second submit used to grade every Hole as blank, turning the
            // correct "em" wrong and the wrong zero ending correct.
            const t = await setup("kind");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "em");
            session.setAnswer(3, "e");
            await session.submit();
            await session.submit();
            expect(session.grades).toEqual([null, null, true, false]);
        });

        it("marks the Sentence completed only once", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "m");
            await session.submit();
            await session.submit();
            expect(t.store.markCompleted).toHaveBeenCalledOnce();
        });

        it("ignores answers while graded", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            await session.submit();
            session.setAnswer(2, "m");
            expect(session.answers).toEqual({ 2: "" });
            expect(session.grades).toEqual([null, null, false, null]);
        });
    });

    describe("reset", () => {
        it("blanks every answer, so the same Sentence can be answered again", async () => {
            const t = await setup("kind");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "er");
            session.setAnswer(3, "e");
            await session.submit();

            session.reset();
            expect(session.phase).toBe("answering");
            expect(session.answers).toEqual({ 2: "", 3: "" });
            expect(session.grades).toBeNull();
            expect(session.allCorrect).toBe(false);

            session.setAnswer(2, "em");
            await session.submit();
            expect(session.allCorrect).toBe(true);
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("kind"));
        });

        it("blanks answers while answering", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "n");
            session.reset();
            expect(session.phase).toBe("answering");
            expect(session.answers).toEqual({ 2: "" });
        });
    });

    describe("new sentence", () => {
        it("moves on with blank answers and no explanation", async () => {
            const t = await setup("dem", "kind");
            const session = t.session();
            await session.start();
            session.setAnswer(2, "m");
            await session.submit();
            await session.explain();

            await session.newSentence();
            expect(session.phase).toBe("answering");
            expect(session.current).toEqual({ ref: t.refOf("kind"), words: SENTENCES.kind });
            expect(session.answers).toEqual({ 2: "", 3: "" });
            expect(session.grades).toBeNull();
            expect(session.explanation).toEqual({ status: "none" });
        });

        it("applies only the latest of overlapping loads", async () => {
            const t = await setup("ein", "dem");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            session.newSentence();

            await loads.calls[1].release(); // the latest load picks "ein"
            expect(session.current?.ref).toEqual(t.refOf("ein"));
            await loads.calls[0].release(); // the first picks "dem", too late
            expect(session.phase).toBe("answering");
            expect(session.current).toEqual({ ref: t.refOf("ein"), words: SENTENCES.ein });
        });

        it("is not emptied by an earlier load that found no Article", async () => {
            const t = await setup("dem");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            session.newSentence();
            await loads.calls[1].release();
            await t.damage();
            await loads.calls[0].release(); // finds no readable Article, too late
            expect(session.phase).toBe("answering");
            expect(session.current?.ref).toEqual(t.refOf("dem"));
        });

        it("keeps ref and words together when reads arrive out of order", async () => {
            // The words on screen used to come from one Sentence and the ref
            // from another, so a correct submit marked the wrong Sentence.
            const t = await setup("dem", "ein");
            const reads = held(t.store.getSentence);
            const session = t.session({ getSentence: reads });
            session.start();
            await settle(); // picks "dem" and waits to read it
            session.newSentence();
            await settle(); // picks "ein" and waits to read it
            expect(reads.calls.map((call) => call.args[0])).toEqual([t.refOf("dem"), t.refOf("ein")]);

            await reads.calls[1].release(); // "ein" is read first
            await reads.calls[0].release(); // then "dem", too late
            expect(session.current).toEqual({ ref: t.refOf("ein"), words: SENTENCES.ein });

            await session.submit(); // a blank zero ending is correct
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("ein"));
        });

        it("is empty once no Article can be read any more", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            await t.damage();
            await session.newSentence();
            expect(session.phase).toBe("empty");
            expect(session.current).toBeNull();
            expect(session.answers).toEqual({});
            expect(t.report).not.toHaveBeenCalled();
        });
    });

    describe("a failed load", () => {
        it("is reported and returns to the Sentence being answered", async () => {
            const t = await setup("kind");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await loads.calls[0].release();
            session.setAnswer(2, "em");

            session.newSentence();
            expect(session.phase).toBe("loading");
            await loads.calls[1].fail(new Error("Permission denied"));
            expect(t.report).toHaveBeenCalledExactlyOnceWith("Permission denied");
            expect(session.phase).toBe("answering");
            expect(session.current).toEqual({ ref: t.refOf("kind"), words: SENTENCES.kind });
            expect(session.answers).toEqual({ 2: "em", 3: "" });
        });

        it("returns to a graded Sentence with its grades", async () => {
            const t = await setup("kind");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await loads.calls[0].release();
            session.setAnswer(2, "em");
            session.setAnswer(3, "e");
            await session.submit();

            session.newSentence();
            expect(session.grades).toBeNull();
            await loads.calls[1].fail(new Error("Permission denied"));
            expect(session.phase).toBe("graded");
            expect(session.grades).toEqual([null, null, true, false]);
        });

        it("reports a Sentence that could no longer be read", async () => {
            const t = await setup("dem", "ein");
            const reads = held(t.store.getSentence);
            const session = t.session({ getSentence: reads });
            session.start();
            await settle();
            await reads.calls[0].release();

            session.newSentence(); // picks "ein"
            await settle();
            await t.damage(); // before "ein" is read
            await reads.calls[1].release();
            expect(t.report).toHaveBeenCalledExactlyOnceWith(STALE);
            expect(session.phase).toBe("answering");
            expect(session.current?.ref).toEqual(t.refOf("dem"));
        });

        it("fails when there is no Sentence to return to, until a new Sentence loads", async () => {
            const t = await setup("dem");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await loads.calls[0].fail(new Error("Permission denied"));
            expect(t.report).toHaveBeenCalledExactlyOnceWith("Permission denied");
            expect(session.phase).toBe("failed");
            expect(session.current).toBeNull();

            session.newSentence();
            await loads.calls[1].release();
            expect(session.phase).toBe("answering");
            expect(session.current?.ref).toEqual(t.refOf("dem"));
        });

        it("is dropped without a report once a later load has begun", async () => {
            const t = await setup("dem");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            session.newSentence();
            await loads.calls[1].release();
            await loads.calls[0].fail(new Error("Permission denied"));
            expect(t.report).not.toHaveBeenCalled();
            expect(session.phase).toBe("answering");
        });
    });

    describe("a failed completion", () => {
        it("is reported, leaves the Sentence graded correct and is not retried", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            await t.damage();
            session.setAnswer(2, "m");
            await session.submit();
            expect(t.report).toHaveBeenCalledExactlyOnceWith(STALE);
            expect(session.phase).toBe("graded");
            expect(session.allCorrect).toBe(true);

            await session.submit();
            expect(t.store.markCompleted).toHaveBeenCalledOnce();
        });
    });

    describe("explanation", () => {
        it("loads for the current Sentence", async () => {
            const t = await setup("dem");
            const explanations = held(t.explain);
            const session = t.session({ explain: explanations });
            await session.start();
            session.explain();
            expect(session.explanation).toEqual({ status: "loading" });
            expect(explanations.calls[0].args).toEqual([SENTENCES.dem]);

            await explanations.calls[0].release();
            expect(session.explanation).toEqual({ status: "loaded", entries: ENTRIES });
        });

        it("is requested once while in flight or loaded", async () => {
            const t = await setup("dem");
            const explanations = held(t.explain);
            const session = t.session({ explain: explanations });
            await session.start();
            session.explain();
            session.explain();
            await explanations.calls[0].release();
            session.explain();
            expect(explanations.calls).toHaveLength(1);
        });

        it("is reported on failure and can be retried", async () => {
            const failure = "The explanation request failed with status 401: No auth credentials found";
            const t = await setup("dem");
            const explanations = held(t.explain);
            const session = t.session({ explain: explanations });
            await session.start();
            session.explain();
            await explanations.calls[0].fail(new ExplanationError("http", failure, 401));
            expect(t.report).toHaveBeenCalledExactlyOnceWith(failure);
            expect(session.explanation).toEqual({ status: "none" });

            session.explain();
            await explanations.calls[1].release();
            expect(session.explanation).toEqual({ status: "loaded", entries: ENTRIES });
        });

        it("survives a reset, whether in flight or loaded", async () => {
            const t = await setup("dem");
            const explanations = held(t.explain);
            const session = t.session({ explain: explanations });
            await session.start();
            session.explain();
            session.reset();
            await explanations.calls[0].release();
            expect(session.explanation).toEqual({ status: "loaded", entries: ENTRIES });

            await session.submit();
            session.reset();
            expect(session.explanation).toEqual({ status: "loaded", entries: ENTRIES });
        });

        it("is dropped when it arrives after a new Sentence", async () => {
            const t = await setup("dem", "ein");
            const explanations = held(t.explain);
            const session = t.session({ explain: explanations });
            await session.start();
            session.explain();
            await session.newSentence();
            session.explain();

            await explanations.calls[0].release(); // explains "dem", too late
            expect(session.explanation).toEqual({ status: "loading" });
            await explanations.calls[1].release();
            expect(session.explanation).toEqual({ status: "loaded", entries: ENTRIES });
        });

        it("is dropped without a report when it fails after a new Sentence", async () => {
            const t = await setup("dem", "ein");
            const explanations = held(t.explain);
            const session = t.session({ explain: explanations });
            await session.start();
            session.explain();
            await session.newSentence();
            await explanations.calls[0].fail("Explanation request failed");
            expect(t.report).not.toHaveBeenCalled();
            expect(session.explanation).toEqual({ status: "none" });
        });
    });

    describe("without an explanation source", () => {
        it("cannot explain before the explainer has resolved", async () => {
            const t = await setup("dem");
            const explainers = held(async () => t.explain);
            const session = t.session({ explainer: explainers });
            expect(session.canExplain).toBe(false);
            expect(explainers.calls).toHaveLength(0); // creating the session does no I/O

            const started = session.start();
            await settle(); // the Sentence has loaded, the explainer has not
            expect(session.phase).toBe("answering");
            expect(session.canExplain).toBe(false);
            await session.explain();
            expect(session.explanation).toEqual({ status: "none" });
            expect(t.explain).not.toHaveBeenCalled();

            await explainers.calls[0].release();
            await started;
            expect(session.canExplain).toBe(true);
            await session.explain();
            expect(session.explanation).toEqual({ status: "loaded", entries: ENTRIES });
        });

        it("resolves the explainer on start even after a new Sentence", async () => {
            const t = await setup("dem", "ein");
            const session = t.session();
            await session.newSentence();
            expect(session.canExplain).toBe(false);

            await session.start();
            expect(session.canExplain).toBe(true);
            expect(session.current?.ref).toEqual(t.refOf("dem"));
            expect(t.store.randomSentence).toHaveBeenCalledOnce();
        });

        it("cannot explain when the explainer resolves to null", async () => {
            const t = await setup("dem");
            const session = t.session({ explainer: async () => null });
            await session.start();
            expect(session.canExplain).toBe(false);

            await session.explain();
            expect(session.explanation).toEqual({ status: "none" });
            expect(t.report).not.toHaveBeenCalled();
        });

        it("reports a rejecting explainer once and cannot explain", async () => {
            const t = await setup("dem", "ein");
            const explainer = vi.fn(async (): Promise<Explain | null> => {
                throw new Error("Permission denied");
            });
            const session = t.session({ explainer });
            await session.start();
            expect(session.phase).toBe("answering");
            expect(session.canExplain).toBe(false);

            await session.explain();
            await session.newSentence();
            await session.start();
            expect(t.report).toHaveBeenCalledExactlyOnceWith("Permission denied");
            expect(explainer).toHaveBeenCalledOnce();
            expect(session.canExplain).toBe(false);
        });
    });

    describe("commands outside their phases", () => {
        it("do nothing while loading", async () => {
            const t = await setup("dem");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            session.setAnswer(2, "m");
            session.reset();
            await session.submit();
            await session.explain();
            expect(session.phase).toBe("loading");
            expect(t.explain).not.toHaveBeenCalled();
            expect(t.store.markCompleted).not.toHaveBeenCalled();

            await loads.calls[0].release();
            expect(session.answers).toEqual({ 2: "" });
        });

        it("do nothing while empty", async () => {
            const t = await setup();
            await t.damage();
            const session = t.session();
            await session.start();
            session.setAnswer(2, "m");
            session.reset();
            await session.submit();
            await session.explain();
            expect(session.phase).toBe("empty");
            expect(t.explain).not.toHaveBeenCalled();
            expect(t.store.markCompleted).not.toHaveBeenCalled();
        });
    });

    it("exposes commands that work unbound", async () => {
        const t = await setup("dem");
        const session = t.session();
        const { start, setAnswer, submit } = session;
        await start();
        setAnswer(2, "m");
        await submit();
        expect(session.allCorrect).toBe(true);
    });
});
