<script lang="ts">
    import Sentence from "$lib/components/Sentence.svelte";
    import { platform } from "#platform";
    import { createPracticeSession } from "$lib/practice.svelte.js";

    const session = createPracticeSession({
        store: platform.articles,
        report: (text) => void platform.notices.error(text),
    });
    session.start();
</script>

{#if session.phase === "empty"}
    <p>There is nothing to practise yet. Import an Article first.</p>
{:else}
    <div class="flex w-full h-full justify-start flex-col gap-20">
        <Sentence {session} />
    </div>
{/if}
