<script lang="ts">
    import Sentence from "$lib/components/Sentence.svelte";
    import { articles } from "$lib/articles.tauri";
    import { notices } from "$lib/notices.tauri";
    import { createPracticeSession } from "$lib/practice.svelte.js";

    const session = createPracticeSession({
        store: articles,
        report: (text) => void notices.error(text),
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
