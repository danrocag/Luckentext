<script module lang="ts">
    export type State = "loading" | "hidden" | "shown";
</script>


<script lang="ts">
    import { Button } from "$lib/components/ui/button/index.js";
    import * as InputGroup from "$lib/components/ui/input-group/index.js";
    import {type Word, type Hole} from "$lib/words";

    let {
        words = [],
        sentence_state = "loading"
    }: { words: Word[], sentence_state: State} = $props();

    let form: HTMLFormElement;
    let submitted: Map<number, string> = $state(new Map());

    function calc_correct(): Array<boolean | null> {
        return Array.from(words, (word, index) => {
            if (typeof word === "string") {
                return true;
            } else {
                let submitted_word = word.prefix+submitted.get(index)!;
                return submitted_word === word.full;
            }
        });
    }

    let correct: (boolean | null)[] = $derived.by(calc_correct);

    let all_correct = $derived( correct.every(el => el || el === null) )

    function submit() {
        sentence_state = "shown";
        submitted = new Map(Array.from(
            form.querySelectorAll<HTMLInputElement>("input"),
            (el, index) => [parseInt(el.dataset.index!), el.value.toLowerCase()],
        ));
    }

    function reset_sentence() {
        sentence_state = "hidden";
        form.querySelectorAll<HTMLInputElement>("input").forEach((element) => {
            element.value = "";
        });
        submitted = new Map();
    }
</script>

{#snippet wordBadge(word : string, classes: string)}
    <InputGroup.Root class="flex-1 h-auto self-stretch min-w-min {classes}">
        <InputGroup.Input class="max-w-0" disabled/>
        <InputGroup.Addon align="inline-start" class="text-primary">{word}</InputGroup.Addon>
    </InputGroup.Root>
{/snippet}

<div class="flex flex-col gap-10 {sentence_state === "loading" ? "hidden" : ""}">
    <form class="flex flex-wrap gap-4 items-center text-xl" onsubmit={submit} bind:this={form}>
        {#each words as word, i}
            {#if typeof word === "string"}
                {@render wordBadge(word, "")}
            {:else if sentence_state == "hidden"}
                <InputGroup.Root class="flex-1 h-auto self-stretch min-w-min bg-orange-200">
                    <InputGroup.Input data-index={i} class="field-sizing-content"/>
                    <InputGroup.Addon align="inline-start" class="field-sizing-content">{word.prefix}</InputGroup.Addon>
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
        <Button variant="outline" class="flex-auto" onclick={reset_sentence}>Reset</Button>
        <Button variant="outline" class="flex-auto">Explain</Button>
    </div>
</div>


{@debug sentence_state}
{@debug words}
{@debug submitted}
