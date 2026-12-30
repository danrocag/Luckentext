<script lang="ts">
    import type { Credit } from "$lib/platform/platform";

    let { credit }: { credit: Credit } = $props();

    /** Plain Enter on a focused link follows it instead of submitting the Sentence. */
    function onkeydown(event: KeyboardEvent) {
        if (event.key === "Enter" && !event.metaKey && !event.ctrlKey) event.stopPropagation();
    }
</script>

<!-- A new tab, since the answers to the current Sentence are not saved. -->
<!-- A followed link does not keep focus, so that Enter keeps submitting the Sentence afterwards. A click never
     focuses it, and it is blurred when followed with the keyboard. -->
{#snippet link(href: string, text: string)}
    <a
        {href}
        target="_blank"
        rel="noopener"
        class="underline underline-offset-3 hover:text-foreground"
        onmousedown={(event) => event.preventDefault()}
        onclick={(event) => event.currentTarget.blur()}
        {onkeydown}>{text}</a
    >
{/snippet}

<p class="max-w-4xl text-sm text-muted-foreground">
    Adapted from the article {@render link(credit.url, `"${credit.title}"`)} by {@render link(
        credit.authorsUrl,
        "its authors",
    )} on German Wikipedia. Sentences were selected, some of their words were made into Blanks, and Candidate forms and
    Explanations were added. The original and this adaptation are licensed under {@render link(
        "https://creativecommons.org/licenses/by-sa/4.0/",
        "CC BY-SA 4.0",
    )}.
</p>
