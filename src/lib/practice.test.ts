import { describe, expect, it, vi } from "vitest";
import {
    type SentenceRef,
    createEditableArticleStore,
    createMemoryArticleFiles,
    createMemoryProgressRecords,
} from "$lib/articles";
import { type PracticeSession, type PracticeSessionDeps, createPracticeSession } from "$lib/practice.svelte.js";
import type { Blank, Sentence } from "$lib/blanks";

/** Two Candidate forms, one correct. */
const EIN: Blank = {
    observed: "ein",
    lemma: "ein",
    candidates: ["einen", "ein"],
    correct: { ein: "standard" },
    explanation: ["„Hund“ ist hier Nominativ."],
};

/** Three Candidate forms, one correct. */
const DEM: Blank = {
    observed: "dem",
    lemma: "der",
    candidates: ["den", "dem", "des"],
    correct: { dem: "standard" },
    explanation: ["„helfen“ regiert den Dativ."],
};

/** A standard and a marked form. */
const DES: Blank = {
    observed: "des",
    lemma: "der",
    candidates: ["des", "dem"],
    correct: { des: "standard", dem: "marked" },
    explanation: ["„wegen“ regiert den Genitiv.", "Der Dativ ist umgangssprachlich."],
};

/** The Sentences of the one Article every test practises, in order. */
const SENTENCES = {
    dem: ["Ich helfe ", DEM, " Mann."],
    ein: ["Das ist ", EIN, " Hund."],
    wegen: ["Wegen ", DES, " Regens bleibt er bei ", DEM, " Freund ", EIN, "mal."],
} satisfies Record<string, Sentence>;

type Name = keyof typeof SENTENCES;
const NAMES = Object.keys(SENTENCES) as Name[];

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

type Overrides = Partial<PracticeSessionDeps["store"]>;

/**
 * The real store over memory files, holding one Article with every Sentence
 * above. Each Sentence the store picks at random is the next one in `picks`.
 */
async function setup(...picks: Name[]) {
    // Each pick rolls for the Article, then for the Sentence within it.
    const rolls = picks.flatMap((name) => [0, (NAMES.indexOf(name) + 0.5) / NAMES.length]);
    const files = createMemoryArticleFiles();
    const store = createEditableArticleStore(files, createMemoryProgressRecords(), () => rolls.shift() ?? 0);
    const article = await store.addArticle({
        format_version: 1,
        title: "Übungen",
        origin: "Test",
        sentences: NAMES.map((name) => SENTENCES[name]),
    });
    vi.spyOn(store, "randomSentence");
    vi.spyOn(store, "markCompleted");
    const report = vi.fn<(message: string) => void>();

    return {
        store,
        report,
        refOf: (name: Name): SentenceRef => ({ article, index: NAMES.indexOf(name) }),
        /** Damages every Article file, so the store can no longer read any of them. */
        async damage() {
            for (const name of await files.list()) await files.write(name, "{");
        },
        session(storeMethods: Overrides = {}) {
            return createPracticeSession({
                store: { ...store, ...storeMethods },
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
            expect(session.current).toEqual({ ref: t.refOf("dem"), sentence: SENTENCES.dem });
        });

        it("begins with no answers, the first Blank active and no Explanation open", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            expect(session.answers).toEqual([null, null, null]);
            expect(session.active).toBe(0);
            expect(session.openExplanations).toEqual([]);
            expect(session.grades).toBeNull();
            expect(session.allCorrect).toBe(false);
        });

        it("starts only once", async () => {
            const t = await setup("dem", "ein");
            const session = t.session();
            await session.start();
            await session.start();
            expect(t.store.randomSentence).toHaveBeenCalledOnce();
            expect(session.current?.ref).toEqual(t.refOf("dem"));
        });

        it("keeps a Sentence loaded before the start", async () => {
            const t = await setup("dem", "ein");
            const session = t.session();
            await session.newSentence();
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

    describe("choosing", () => {
        it("chooses a form for the active Blank", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("dem");
            expect(session.answers).toEqual(["dem", null, null]);
            session.choose("des");
            expect(session.answers).toEqual(["des", null, null]);
        });

        it("ignores a form that is not one of the active Blank's Candidates", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("den"); // a Candidate of the second Blank, not the first
            expect(session.answers).toEqual([null, null, null]);
        });

        it("chooses for whichever Blank is activated", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.activate(2);
            expect(session.active).toBe(2);
            session.choose("einen");
            session.activate(1);
            session.choose("dem");
            expect(session.answers).toEqual([null, "dem", "einen"]);
        });

        it("ignores activating a Blank that does not exist", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.activate(1);
            for (const b of [3, -1, 0.5, Number.NaN]) session.activate(b);
            expect(session.active).toBe(1);
        });
    });

    describe("moving between Blanks", () => {
        it("moves the active Blank by one, staying put at either end", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.move(-1);
            expect(session.active).toBe(0);
            session.move(1);
            session.move(1);
            expect(session.active).toBe(2);
            session.move(1);
            expect(session.active).toBe(2);
            session.move(-1);
            expect(session.active).toBe(1);
        });

        it("still moves while graded", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            await session.submit();
            session.move(1);
            expect(session.active).toBe(1);
            session.move(-1);
            session.move(-1);
            expect(session.active).toBe(0);
        });
    });

    describe("cycling through Candidate forms", () => {
        it("goes down from the first and up from the last when nothing is chosen", async () => {
            const t = await setup("dem", "dem");
            const session = t.session();
            await session.start();
            session.cycle(1);
            expect(session.answers).toEqual(["den"]);
            session.reset();
            session.cycle(-1);
            expect(session.answers).toEqual(["des"]);
        });

        it("wraps within the Candidate list", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.choose("des");
            session.cycle(1);
            expect(session.answers).toEqual(["den"]);
            session.cycle(-1);
            expect(session.answers).toEqual(["des"]);
            session.cycle(-1);
            expect(session.answers).toEqual(["dem"]);
        });

        it("changes only the active Blank's choice and stays on it", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.activate(1);
            session.cycle(1);
            expect(session.answers).toEqual([null, "den", null]);
            expect(session.active).toBe(1);
        });

        it("does nothing while graded", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.choose("den");
            await session.submit();
            session.cycle(1);
            expect(session.answers).toEqual(["den"]);
        });
    });

    describe("choosing by number", () => {
        it("chooses the n-th Candidate form and moves on", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.chooseNth(2);
            expect(session.answers).toEqual(["dem", null, null]);
            expect(session.active).toBe(1);
            session.chooseNth(3);
            expect(session.answers).toEqual(["dem", "des", null]);
            expect(session.active).toBe(2);
        });

        it("chooses and stays on the last Blank", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.activate(2);
            session.chooseNth(2);
            expect(session.answers).toEqual([null, null, "ein"]);
            expect(session.active).toBe(2);
        });

        it("does nothing for a number with no Candidate form", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            for (const n of [3, 0, -1, 1.5]) session.chooseNth(n);
            expect(session.answers).toEqual([null, null, null]);
            expect(session.active).toBe(0);
        });

        it("does nothing while graded", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            await session.submit();
            session.chooseNth(1);
            expect(session.answers).toEqual([null, null, null]);
            expect(session.active).toBe(0);
        });
    });

    describe("type-ahead", () => {
        it("chooses the first form, in file order, that starts or ends with the typed letters", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            expect(session.typed).toBe("");
            session.type("d");
            expect(session.typed).toBe("d");
            expect(session.answers).toEqual(["den"]);
            session.type("E");
            session.type("m");
            expect(session.typed).toBe("dEm");
            expect(session.answers).toEqual(["dem"]);
        });

        it("matches the ending alone", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("s");
            expect(session.answers).toEqual(["des"]);
        });

        it("ignores a letter that would leave no match", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("m");
            session.type("x");
            expect(session.typed).toBe("m");
            expect(session.answers).toEqual(["dem"]);
            session.type("q");
            expect(session.typed).toBe("m");
        });

        it("does not move on after a unique match", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.type("s");
            expect(session.answers).toEqual(["des", null, null]);
            expect(session.active).toBe(0);
        });

        it("erases the last letter and chooses the first match again", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("d");
            session.type("e");
            session.type("s");
            expect(session.answers).toEqual(["des"]);
            session.erase();
            expect(session.typed).toBe("de");
            expect(session.answers).toEqual(["den"]);
        });

        it("keeps the choice when erasing the last typed letter", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("s");
            session.erase();
            expect(session.typed).toBe("");
            expect(session.answers).toEqual(["des"]);
            session.erase();
            expect(session.answers).toEqual(["des"]);
        });

        it.each([
            ["activate", (s: PracticeSession) => s.activate(1)],
            ["move", (s: PracticeSession) => s.move(1)],
            ["cycle", (s: PracticeSession) => s.cycle(1)],
            ["chooseNth", (s: PracticeSession) => s.chooseNth(1)],
            ["clearTyped", (s: PracticeSession) => s.clearTyped()],
            ["submit", (s: PracticeSession) => void s.submit()],
            ["reset", (s: PracticeSession) => s.reset()],
        ])("is cleared by %s", async (_name, command) => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.type("d");
            command(session);
            expect(session.typed).toBe("");
        });

        it("is cleared by a new Sentence", async () => {
            const t = await setup("wegen", "dem");
            const session = t.session();
            await session.start();
            session.type("d");
            await session.newSentence();
            expect(session.typed).toBe("");
        });

        it("keeps the choice when the typed letters are cleared", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("s");
            session.clearTyped();
            expect(session.answers).toEqual(["des"]);
        });

        it("is not cleared by choosing with the mouse", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("d");
            session.choose("des");
            expect(session.typed).toBe("d");
        });

        it("does nothing while graded", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            await session.submit();
            session.type("d");
            session.erase();
            expect(session.typed).toBe("");
            expect(session.answers).toEqual([null]);
        });
    });

    describe("submitting", () => {
        it("grades standard, marked and wrong forms", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("dem"); // marked
            session.activate(1);
            session.choose("dem"); // standard
            session.activate(2);
            session.choose("einen"); // wrong
            await session.submit();
            expect(session.phase).toBe("graded");
            expect(session.grades).toEqual(["marked", "standard", "wrong"]);
            expect(session.allCorrect).toBe(false);
            expect(t.store.markCompleted).not.toHaveBeenCalled();
        });

        it("is allowed with Blanks unanswered, which are wrong", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.activate(1);
            session.choose("dem");
            await session.submit();
            expect(session.grades).toEqual(["wrong", "standard", "wrong"]);
        });

        it("opens the Explanation of every wrong Blank and activates the first", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("des");
            session.activate(2);
            await session.submit();
            expect(session.openExplanations).toEqual([1, 2]);
            expect(session.active).toBe(1);
        });

        it("leaves the active Blank and opens nothing when no Blank is wrong", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("dem");
            session.activate(2);
            session.choose("ein");
            session.activate(1);
            session.choose("dem");
            await session.submit();
            expect(session.grades).toEqual(["marked", "standard", "standard"]);
            expect(session.openExplanations).toEqual([]);
            expect(session.active).toBe(1);
        });

        it("marks the Sentence completed when no Blank is wrong, marked forms included", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("dem");
            session.activate(1);
            session.choose("dem");
            session.activate(2);
            session.choose("ein");
            await session.submit();
            expect(session.allCorrect).toBe(true);
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("wegen"));
            expect((await t.store.listArticles()).articles[0].completed).toBe(1 / 3);
        });

        it("keeps the grades and completes only once when submitted again", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.choose("dem");
            await session.submit();
            await session.submit();
            expect(session.grades).toEqual(["standard"]);
            expect(t.store.markCompleted).toHaveBeenCalledOnce();
        });

        it("ignores choices while graded, but a Blank can still be activated", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            await session.submit();
            session.activate(2);
            session.choose("ein");
            expect(session.active).toBe(2);
            expect(session.answers).toEqual([null, null, null]);
            expect(session.grades).toEqual(["wrong", "wrong", "wrong"]);
        });
    });

    describe("Explanations after grading", () => {
        it("opens and closes the active Blank's Explanation", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("des");
            session.activate(1);
            session.choose("dem");
            await session.submit();
            expect(session.openExplanations).toEqual([2]);

            session.activate(0);
            session.toggleExplanation();
            expect(session.openExplanations).toEqual([0, 2]);
            session.activate(2);
            session.toggleExplanation();
            expect(session.openExplanations).toEqual([0]);
            session.toggleExplanation();
            expect(session.openExplanations).toEqual([0, 2]);
        });

        it("opens every Explanation at once", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("des");
            await session.submit();
            session.showAllExplanations();
            expect(session.openExplanations).toEqual([0, 1, 2]);
        });

        it("does nothing while answering", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.toggleExplanation();
            session.showAllExplanations();
            expect(session.openExplanations).toEqual([]);
        });
    });

    describe("reset", () => {
        it("clears answers, closes Explanations and activates the first Blank", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.choose("dem");
            session.activate(2);
            session.choose("einen");
            await session.submit();

            session.reset();
            expect(session.phase).toBe("answering");
            expect(session.answers).toEqual([null, null, null]);
            expect(session.openExplanations).toEqual([]);
            expect(session.active).toBe(0);
            expect(session.grades).toBeNull();
            expect(session.allCorrect).toBe(false);
        });

        it("lets the same Sentence be answered again", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.choose("den");
            await session.submit();
            session.reset();
            session.choose("dem");
            await session.submit();
            expect(session.allCorrect).toBe(true);
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("dem"));
        });

        it("clears answers while answering", async () => {
            const t = await setup("wegen");
            const session = t.session();
            await session.start();
            session.activate(1);
            session.choose("den");
            session.reset();
            expect(session.phase).toBe("answering");
            expect(session.answers).toEqual([null, null, null]);
            expect(session.active).toBe(0);
        });
    });

    describe("new sentence", () => {
        it("moves on with no answers, the first Blank active and no Explanation open", async () => {
            const t = await setup("wegen", "dem");
            const session = t.session();
            await session.start();
            session.activate(2);
            await session.submit();

            await session.newSentence();
            expect(session.phase).toBe("answering");
            expect(session.current).toEqual({ ref: t.refOf("dem"), sentence: SENTENCES.dem });
            expect(session.answers).toEqual([null]);
            expect(session.active).toBe(0);
            expect(session.openExplanations).toEqual([]);
            expect(session.grades).toBeNull();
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
            expect(session.current).toEqual({ ref: t.refOf("ein"), sentence: SENTENCES.ein });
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

        it("keeps ref and Sentence together when reads arrive out of order", async () => {
            // The Sentence on screen used to come from one Sentence and the ref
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
            expect(session.current).toEqual({ ref: t.refOf("ein"), sentence: SENTENCES.ein });

            session.choose("ein");
            await session.submit();
            expect(t.store.markCompleted).toHaveBeenCalledExactlyOnceWith(t.refOf("ein"));
        });

        it("is empty once no Article can be read any more", async () => {
            const t = await setup("dem");
            const session = t.session();
            await session.start();
            session.type("d");
            await t.damage();
            await session.newSentence();
            expect(session.phase).toBe("empty");
            expect(session.current).toBeNull();
            expect(session.answers).toEqual([]);
            expect(session.typed).toBe("");
            expect(t.report).not.toHaveBeenCalled();
        });
    });

    describe("a failed load", () => {
        it("is reported and returns to the Sentence being answered", async () => {
            const t = await setup("wegen");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await loads.calls[0].release();
            session.activate(1);
            session.choose("dem");

            session.newSentence();
            expect(session.phase).toBe("loading");
            await loads.calls[1].fail(new Error("Permission denied"));
            expect(t.report).toHaveBeenCalledExactlyOnceWith("Permission denied");
            expect(session.phase).toBe("answering");
            expect(session.current).toEqual({ ref: t.refOf("wegen"), sentence: SENTENCES.wegen });
            expect(session.answers).toEqual([null, "dem", null]);
            expect(session.active).toBe(1);
        });

        it("returns to a graded Sentence with its grades and open Explanations", async () => {
            const t = await setup("wegen");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await loads.calls[0].release();
            session.choose("des");
            await session.submit();

            session.newSentence();
            expect(session.grades).toBeNull();
            await loads.calls[1].fail(new Error("Permission denied"));
            expect(session.phase).toBe("graded");
            expect(session.grades).toEqual(["standard", "wrong", "wrong"]);
            expect(session.openExplanations).toEqual([1, 2]);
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
            session.choose("dem");
            await session.submit();
            expect(t.report).toHaveBeenCalledExactlyOnceWith(STALE);
            expect(session.phase).toBe("graded");
            expect(session.allCorrect).toBe(true);

            await session.submit();
            expect(t.store.markCompleted).toHaveBeenCalledOnce();
        });
    });

    describe("commands outside their phases", () => {
        /** Calls every command but `start` and `newSentence`. */
        async function tryAll(session: PracticeSession) {
            session.activate(1);
            session.move(1);
            session.choose("dem");
            session.cycle(1);
            session.chooseNth(1);
            session.type("d");
            session.erase();
            session.clearTyped();
            session.toggleExplanation();
            session.showAllExplanations();
            session.reset();
            await session.submit();
        }

        it("do nothing while loading", async () => {
            const t = await setup("wegen");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await tryAll(session);
            expect(session.phase).toBe("loading");
            expect(t.store.markCompleted).not.toHaveBeenCalled();

            await loads.calls[0].release();
            expect(session.answers).toEqual([null, null, null]);
            expect(session.active).toBe(0);
            expect(session.typed).toBe("");
        });

        it("do nothing while empty", async () => {
            const t = await setup();
            await t.damage();
            const session = t.session();
            await session.start();
            await tryAll(session);
            expect(session.phase).toBe("empty");
            expect(session.answers).toEqual([]);
            expect(session.active).toBe(0);
            expect(t.store.markCompleted).not.toHaveBeenCalled();
        });

        it("do nothing while failed", async () => {
            const t = await setup("dem");
            const loads = held(t.store.randomSentence);
            const session = t.session({ randomSentence: loads });
            session.start();
            await loads.calls[0].fail(new Error("Permission denied"));
            await tryAll(session);
            expect(session.phase).toBe("failed");
            expect(session.active).toBe(0);
            expect(session.openExplanations).toEqual([]);
            expect(t.store.markCompleted).not.toHaveBeenCalled();
        });
    });

    it("exposes commands that work unbound", async () => {
        const t = await setup("dem");
        const session = t.session();
        const { start, choose, submit } = session;
        await start();
        choose("dem");
        await submit();
        expect(session.allCorrect).toBe(true);
    });
});
