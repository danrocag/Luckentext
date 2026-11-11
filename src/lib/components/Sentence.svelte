<script lang="ts">
    import { Button } from "$lib/components/ui/button/index.js";
    import * as Table from "$lib/components/ui/table/index.js";
    import * as InputGroup from "$lib/components/ui/input-group/index.js";
    import { type PracticeSession } from "$lib/practice.svelte.js";

    let { session }: { session: PracticeSession } = $props();
</script>

{#snippet wordBadge(word: string, classes: string)}
    <InputGroup.Root class="flex-1 h-auto self-stretch min-w-min {classes}">
        <InputGroup.Input class="max-w-0" disabled />
        <InputGroup.Addon align="inline-start" class="text-primary"
            >{word}</InputGroup.Addon
        >
    </InputGroup.Root>
{/snippet}

{#if session.current}
    <div class="flex flex-col gap-10">
        <form
            class="flex flex-wrap gap-4 items-center text-xl"
            onsubmit={(event) => {
                event.preventDefault();
                session.submit();
            }}
        >
            {#each session.current.words as word, i}
                {#if typeof word === "string"}
                    {@render wordBadge(word, "")}
                {:else if session.grades}
                    {@render wordBadge(
                        word.full,
                        session.grades[i] ? "bg-green-500" : "bg-red-400",
                    )}
                {:else}
                    <InputGroup.Root
                        class="flex-1 h-auto self-stretch min-w-min bg-orange-200"
                    >
                        <InputGroup.Input
                            class="field-sizing-content"
                            disabled={session.phase !== "answering"}
                            bind:value={
                                () => session.answers[i],
                                (text: string) => session.setAnswer(i, text)
                            }
                        />
                        <InputGroup.Addon
                            align="inline-start"
                            class="field-sizing-content"
                            >{word.prefix}</InputGroup.Addon
                        >
                    </InputGroup.Root>
                {/if}
            {/each}
            <input type="submit" style="display: none" />
        </form>

        <div class="flex gap-4 items-center">
            <Button
                variant="outline"
                class="flex-auto green"
                onclick={() => session.submit()}>Submit</Button
            >
            <Button
                variant="outline"
                class="flex-auto"
                onclick={() => session.reset()}>Reset</Button
            >
            <Button
                variant="outline"
                class="flex-auto"
                onclick={() => session.newSentence()}>New sentence</Button
            >
            <Button
                variant="outline"
                class="flex-auto"
                onclick={() => session.explain()}>Explain</Button
            >
        </div>

        <div class="flex gap-4 items-center">
            {#if session.explanation.status === "loaded"}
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
                    {#each session.explanation.entries as entry}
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
            {:else if session.explanation.status === "loading"}
                Loading...
            {/if}
        </div>
    </div>
{:else if session.phase === "failed"}
    <div class="flex flex-col gap-10">
        <p>No Sentence could be loaded.</p>
        <div class="flex gap-4 items-center">
            <Button
                variant="outline"
                class="flex-auto"
                onclick={() => session.newSentence()}>New sentence</Button
            >
        </div>
    </div>
{/if}
