<script lang="ts">
    import { Button } from "$lib/components/ui/button/index.js";
    import * as InputGroup from "$lib/components/ui/input-group/index.js";
    import * as Kbd from "$lib/components/ui/kbd/index.js";
    import { tick } from "svelte";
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
    };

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
