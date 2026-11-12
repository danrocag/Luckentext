<script lang="ts">
    import { message } from "@tauri-apps/plugin-dialog";
    import Sentence from "$lib/components/Sentence.svelte";
    import { articles } from "$lib/articles.tauri";
    import { loadExplainer } from "$lib/explain";
    import { createPracticeSession } from "$lib/practice.svelte.js";
    import { settings } from "$lib/settings.tauri";

    const session = createPracticeSession({
        store: articles,
        explainer: () => loadExplainer({ fetch, settings: settings.load }),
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
