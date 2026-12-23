<script lang="ts">
    import { Badge } from "$lib/components/ui/badge/index.js";
    import { Button } from "$lib/components/ui/button/index.js";
    import * as Card from "$lib/components/ui/card/index.js";
    import * as Command from "$lib/components/ui/command/index.js";
    import * as Kbd from "$lib/components/ui/kbd/index.js";
    import * as Popover from "$lib/components/ui/popover/index.js";
    import { toast } from "svelte-sonner";
    import { type Blank, type Grade, blankWidth, isBlank, typeAheadMatches } from "$lib/blanks";
    import { type PracticePhase, type PracticeSession } from "$lib/practice.svelte.js";
    import { type ButtonCommand, type PracticeCommand, commandFor, isMac, shortcutKeys } from "$lib/shortcuts";

    let { session }: { session: PracticeSession } = $props();

    const mac = isMac(navigator.userAgent);
    const keys = shortcutKeys(mac);
    /** Shared by the keys and the buttons. */
    function run(command: PracticeCommand) {
        switch (command.name) {
            case "submit":
                return void session.submit();
            case "reset":
                return session.reset();
            case "newSentence":
                return void session.newSentence();
            case "move":
                return session.move(command.step);
            case "cycle":
                return session.cycle(command.step);
            case "chooseNth":
                return session.chooseNth(command.n);
            case "type":
                return session.type(command.letter);
            case "erase":
                return session.erase();
            case "clearTyped":
                return session.clearTyped();
            case "toggleExplanation":
                return session.toggleExplanation();
            case "showAllExplanations":
                return session.showAllExplanations();
        }
    }

    function onkeydown(event: KeyboardEvent) {
        const command = commandFor(event, mac);
        if (command === null) return;
        // A focused command button keeps Enter for itself, as keyboard users expect.
        if (command.name === "submit" && event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        // Held arrows and a held Backspace may repeat; a held Enter, digit or letter must not run twice.
        const repeats = command.name === "move" || command.name === "cycle" || command.name === "erase";
        if (event.repeat && !repeats) return;
        run(command);
    }

    /** The pieces of the current Sentence, each Blank with its index among the Blanks. */
    const pieces = $derived.by(() => {
        let b = 0;
        return (session.current?.sentence ?? []).map((piece) =>
            isBlank(piece) ? { blank: piece, b: b++ } : { text: piece },
        );
    });

    const widthOf = (blank: Blank) => `${blankWidth(blank) + 1}ch`;

    const gradeClass: Record<Grade, string> = {
        standard: "border-green-600 bg-green-100 dark:bg-green-950",
        marked: "border-amber-500 bg-amber-100 dark:bg-amber-950",
        wrong: "border-red-600 bg-red-100 dark:bg-red-950",
    };

    function onBlankClick(b: number) {
        session.activate(b);
        if (session.phase === "graded") session.toggleExplanation();
    }

    let previousPhase: PracticePhase | undefined;

    // React to entering a phase, not to staying in it.
    $effect(() => {
        const phase = session.phase;
        const from = previousPhase;
        previousPhase = phase;
        if (phase === from) return;
        if (phase === "answering") {
            // A button clicked to get here would otherwise keep Enter from submitting.
            if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
        } else if (phase === "graded" && from === "answering" && session.allCorrect) {
            toast.success("All correct!", {
                description: `Press ${keys.newSentence.join(" ")} for a new sentence.`,
            });
        }
    });
</script>

<svelte:window {onkeydown} />

{#snippet commandButton(command: ButtonCommand, label: string, unavailable = false)}
    <!-- Shown as unavailable in the phases where the command does nothing. -->
    <Button
        variant="outline"
        class={["flex-auto", unavailable && "opacity-50"]}
        aria-disabled={unavailable}
        onclick={() => run({ name: command })}
    >
        {label}
        <Kbd.Group>
            {#each keys[command] as key}
                <Kbd.Root>{key}</Kbd.Root>
            {/each}
        </Kbd.Group>
    </Button>
{/snippet}

{#snippet explanation(blank: Blank, b: number)}
    {@const grade = session.grades?.[b]}
    {@const choice = session.answers[b]}
    <Card.Root size="sm" class="my-3 w-full font-sans text-base leading-normal">
        <Card.Header>
            <Card.Title>
                {blank.observed}
                {#if blank.lemma !== blank.observed}
                    <span class="font-normal text-muted-foreground">({blank.lemma})</span>
                {/if}
            </Card.Title>
            {#if grade === "wrong"}
                <Card.Description>{choice === null ? "Nichts gewählt." : `Gewählt: „${choice}“`}</Card.Description>
            {:else if grade === "marked"}
                <Card.Description>„{choice}“ ist markiert, wird aber akzeptiert.</Card.Description>
            {/if}
        </Card.Header>
        <Card.Content>
            {#if blank.explanation.length === 0}
                <p class="text-muted-foreground">Keine Erklärung.</p>
            {:else}
                <ol class="list-decimal pl-5">
                    {#each blank.explanation as step}
                        <li>{step}</li>
                    {/each}
                </ol>
            {/if}
        </Card.Content>
    </Card.Root>
{/snippet}

{#snippet blankChoice(blank: Blank, b: number)}
    {@const grade = session.grades?.[b]}
    {@const choice = session.answers[b]}
    {@const dropdownOpen = session.phase === "answering" && session.active === b}
    <!-- Controlled by the session: the active Blank's dropdown is always open while answering. -->
    <Popover.Root bind:open={() => dropdownOpen, () => {}}>
        <Popover.Trigger>
            {#snippet child({ props })}
                <!-- Never focused, so that Enter always reaches the Sentence's shortcuts. -->
                <Button
                    {...props}
                    variant="ghost"
                    tabindex={-1}
                    onmousedown={(event) => event.preventDefault()}
                    style="min-width: {widthOf(blank)}"
                    class={[
                        "relative mx-0.5 h-auto rounded-none rounded-t border-0 border-b-4 px-1 py-0 align-baseline font-serif text-2xl font-normal",
                        grade ? gradeClass[grade] : choice === null ? "border-muted-foreground/40" : "border-primary",
                        session.active === b && "bg-primary/10 ring-2 ring-primary",
                    ]}
                    onclick={() => onBlankClick(b)}
                >
                    {#if grade === "wrong"}
                        {#if choice === null}
                            <span class="text-muted-foreground">—</span>
                        {:else}
                            <s class="text-muted-foreground">{choice}</s>
                        {/if}
                        {blank.observed}
                    {:else if choice === null && !grade}
                        <!-- The Lemma, until a form is chosen. -->
                        <span class="italic text-muted-foreground/50">{blank.lemma}</span>
                    {:else}
                        {choice}
                    {/if}
                    {#if grade === "marked"}
                        <Badge
                            variant="outline"
                            class="absolute -top-3 left-0 border-amber-500 bg-background font-sans text-amber-700"
                            >markiert</Badge
                        >
                    {/if}
                </Button>
            {/snippet}
        </Popover.Trigger>
        <!-- The dropdown never takes focus, so the keys keep going to the Sentence. -->
        <Popover.Content
            side="bottom"
            align="start"
            class="w-auto p-1"
            trapFocus={false}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            interactOutsideBehavior="ignore"
            escapeKeydownBehavior="ignore"
            onmousedown={(event) => event.preventDefault()}
        >
            <Command.Root shouldFilter={false} bind:value={() => choice ?? "", () => {}}>
                {@const typed = dropdownOpen ? session.typed : ""}
                <Command.List>
                    <!-- The typed letters head the list while there are any. -->
                    <Command.Group heading={typed || undefined}>
                        {#each typeAheadMatches(blank, typed) as form (form)}
                            <!-- Numbered by its place among all Candidate forms, so the keys stay the same. -->
                            {@const n = blank.candidates.indexOf(form) + 1}
                            <Command.Item value={form} onSelect={() => session.choose(form)}>
                                {form}
                                {#if n <= 9}
                                    <Command.Shortcut>{n}</Command.Shortcut>
                                {/if}
                            </Command.Item>
                        {/each}
                    </Command.Group>
                </Command.List>
            </Command.Root>
        </Popover.Content>
    </Popover.Root>
{/snippet}

{#if session.current}
    <div class="flex flex-col gap-10 max-w-4xl">
        <div class="font-serif text-2xl leading-loose">
            {#each pieces as piece}
                {#if "text" in piece}
                    <span class="whitespace-pre-wrap">{piece.text}</span>
                {:else}
                    {@render blankChoice(piece.blank, piece.b)}
                    {#if session.openExplanations.includes(piece.b)}
                        {@render explanation(piece.blank, piece.b)}
                    {/if}
                {/if}
            {/each}
        </div>

        <div class="flex gap-4 items-center">
            {@render commandButton("submit", "Submit")}
            {@render commandButton("reset", "Reset")}
            {@render commandButton("newSentence", "New sentence")}
            {@render commandButton("showAllExplanations", "All explanations", session.phase !== "graded")}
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
