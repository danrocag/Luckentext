<script module lang="ts">
    export type State = "loading" | "hidden" | "shown";
</script>

<script lang="ts">
    import { Button } from "$lib/components/ui/button/index.js";
    import * as Table from "$lib/components/ui/table/index.js";
    import * as InputGroup from "$lib/components/ui/input-group/index.js";
    import { type Word, type Hole } from "$lib/words";
    import { type ExplanationEntry } from "$lib/explain";
    import { message } from "@tauri-apps/plugin-dialog";
    import { fetch_explanation } from "$lib/explain";

    let {
        words = [],
        mark_current_completed = () => {},
        new_sentence,
    }: {
        words: Word[];
        mark_current_completed: () => void;
        new_sentence: () => Promise<Word[]>;
    } = $props();

    type State = "loading" | "hidden" | "shown";
    let component_state: State = $state("loading");
    let form: HTMLFormElement;
    let submitted: Map<number, string> = $state(new Map());

    function calc_correct(): Array<boolean | null> {
        return Array.from(words, (word, index) => {
            if (typeof word === "string") {
                return true;
            } else {
                const submitted_word = word.prefix + submitted.get(index)!;
                return submitted_word === word.full;
            }
        });
    }
    let correct: (boolean | null)[] = $derived.by(calc_correct);

    function calc_all_correct(): boolean {
        return correct.every((el) => el || el === null);
    }
    let all_correct = $derived.by(calc_all_correct);

    function submit() {
        component_state = "shown";
        submitted = new Map(
            Array.from(
                form.querySelectorAll<HTMLInputElement>("input"),
                (el, index) => [
                    parseInt(el.dataset.index!),
                    el.value.toLowerCase(),
                ],
            ),
        );
        if (all_correct) {
            mark_current_completed();
        }
    }

    function reset_sentence() {
        component_state = "hidden";
        form.querySelectorAll<HTMLInputElement>("input").forEach((element) => {
            element.value = "";
        });
        submitted = new Map();
        explanation = undefined;
    }

    function reset_and_new_sentence() {
        new_sentence()
            .then((w) => {
                reset_sentence();
                words = w;
            })
            .catch((msg) => message(msg));
    }

    let explanation: ExplanationEntry[] | undefined | "loading" = $state(undefined);
    function explain() {
        explanation = "loading";
        fetch_explanation(words)
            .then((expl) => (explanation = expl))
            .catch((msg) => {
                explanation = undefined;
                message(msg);
            }
        );
    }

    reset_and_new_sentence();
</script>

{#snippet wordBadge(word: string, classes: string)}
    <InputGroup.Root class="flex-1 h-auto self-stretch min-w-min {classes}">
        <InputGroup.Input class="max-w-0" disabled />
        <InputGroup.Addon align="inline-start" class="text-primary"
            >{word}</InputGroup.Addon
        >
    </InputGroup.Root>
{/snippet}

<div
    class="flex flex-col gap-10 {component_state === 'loading' ? 'hidden' : ''}"
>
    <form
        class="flex flex-wrap gap-4 items-center text-xl"
        onsubmit={submit}
        bind:this={form}
    >
        {#each words as word, i}
            {#if typeof word === "string"}
                {@render wordBadge(word, "")}
            {:else if component_state == "hidden"}
                <InputGroup.Root
                    class="flex-1 h-auto self-stretch min-w-min bg-orange-200"
                >
                    <InputGroup.Input
                        data-index={i}
                        class="field-sizing-content"
                    />
                    <InputGroup.Addon
                        align="inline-start"
                        class="field-sizing-content"
                        >{word.prefix}</InputGroup.Addon
                    >
                </InputGroup.Root>
            {:else if correct[i]}
                {@render wordBadge(word.full, "bg-green-500")}
            {:else}
                {@render wordBadge(word.full, "bg-red-400")}
            {/if}
        {/each}
        <input type="submit" style="display: none" />
    </form>

    <div class="flex gap-4 items-center">
        <Button variant="outline" class="flex-auto green" onclick={submit}
            >Submit</Button
        >

        <Button variant="outline" class="flex-auto" onclick={reset_sentence}
            >Reset</Button
        >
        <Button
            variant="outline"
            class="flex-auto"
            onclick={reset_and_new_sentence}>New sentence</Button
        >
        <Button variant="outline" class="flex-auto" onclick={explain}
            >Explain</Button
        >
    </div>

    <div class="flex gap-4 items-center">
        {#if !(typeof explanation === "undefined") && explanation !== "loading"}
            <Table.Root>
                <Table.Header>
                    <Table.Row>
                        <Table.Head class="w-[100px]">Word</Table.Head>
                        <Table.Head>Casus</Table.Head>
                        <Table.Head>Genus</Table.Head>
                        <Table.Head>Numerus</Table.Head>
                        <Table.Head class="text-end">Details</Table.Head>
                    </Table.Row>
                </Table.Header>
                <Table.Body>
                {#each explanation as entry}
                    <Table.Row>
                        <Table.Cell class="font-medium">{entry.word}</Table.Cell>
                        <Table.Cell>{entry.casus}</Table.Cell>
                        <Table.Cell>{entry.genus}</Table.Cell>
                        <Table.Cell>{entry.numerus}</Table.Cell>
                        <Table.Cell class="text-end">{entry.details}</Table.Cell>
                    </Table.Row>
                {/each}
                </Table.Body>
            </Table.Root>
        {/if}
        {#if explanation == "loading"}
            Loading...
        {/if}
    </div>
</div>