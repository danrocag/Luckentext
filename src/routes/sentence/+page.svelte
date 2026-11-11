<script lang="ts">
    import { message } from "@tauri-apps/plugin-dialog";
    import Sentence from "$lib/components/Sentence.svelte";
    import { articles } from "$lib/articles.tauri";
    import { fetch_explanation } from "$lib/explain";
    import { createPracticeSession } from "$lib/practice.svelte.js";

    const session = createPracticeSession({
        store: articles,
        explain: fetch_explanation,
        report: (text) => void message(text),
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
