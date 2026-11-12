<script lang="ts">
    import { Button } from "$lib/components/ui/button/index.js";
    import * as Table from "$lib/components/ui/table/index.js";
    import * as InputGroup from "$lib/components/ui/input-group/index.js";
    import * as Kbd from "$lib/components/ui/kbd/index.js";
    import { tick } from "svelte";
    import { goto } from "$app/navigation";
    import { toast } from "svelte-sonner";
    import { type PracticePhase, type PracticeSession } from "$lib/practice.svelte.js";
    import { type PracticeCommand, commandFor, isMac, shortcutKeys } from "$lib/shortcuts";

    let { session }: { session: PracticeSession } = $props();

    const mac = isMac(navigator.userAgent);
    const keys = shortcutKeys(mac);
    const run: Record<PracticeCommand, () => void> = {
        submit: () => session.submit(),
        reset: () => session.reset(),
        newSentence: () => session.newSentence(),
        explain,
    };

    // Shared by the Explain button and its shortcut.
    function explain() {
        if (session.canExplain) {
            session.explain();
            return;
        }
        toast("Add an OpenRouter API key in Settings", {
            action: { label: "Settings", onClick: () => goto("/settings") },
        });
    }

    function onkeydown(event: KeyboardEvent) {
        const command = commandFor(event, mac);
        if (command === null) return;
        // A focused button keeps Enter for itself, as keyboard users expect.
        if (command === "submit" && event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        if (!event.repeat) run[command]();
    }

    let form: HTMLFormElement | undefined = $state();
    let previousPhase: PracticePhase | undefined;

    // React to entering a phase, not to staying in it.
    $effect(() => {
        const phase = session.phase;
        const from = previousPhase;
        previousPhase = phase;
        if (phase === from) return;
        if (phase === "answering") {
            // Wait until this Sentence's inputs are rendered and enabled.
            tick().then(() => form?.querySelector<HTMLInputElement>("input[data-hole]")?.focus());
        } else if (phase === "graded" && from === "answering" && session.allCorrect) {
            toast.success("All correct!", {
                description: `Press ${keys.newSentence.join(" ")} for a new sentence.`,
            });
        }
    });
</script>

<svelte:window {onkeydown} />

{#snippet commandButton(command: PracticeCommand, label: string, unavailable = false)}
    <!-- An unavailable command stays clickable, so that it can say why. -->
    <Button
        variant="outline"
        class={["flex-auto", unavailable && "opacity-50"]}
        aria-disabled={unavailable}
        onclick={run[command]}
    >
        {label}
        <Kbd.Group>
            {#each keys[command] as key}
                <Kbd.Root>{key}</Kbd.Root>
            {/each}
        </Kbd.Group>
    </Button>
{/snippet}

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
            bind:this={form}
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
                            data-hole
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
            {@render commandButton("submit", "Submit")}
            {@render commandButton("reset", "Reset")}
            {@render commandButton("newSentence", "New sentence")}
            {@render commandButton("explain", "Explain", !session.canExplain)}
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
            {@render commandButton("newSentence", "New sentence")}
        </div>
    </div>
{/if}
