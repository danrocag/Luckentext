<script lang="ts">
    import Sentence, { type State } from "$lib/components/Sentence.svelte";
    import { type Word } from "$lib/words";
    import { type SentenceRef } from "$lib/articles";
    import { articles } from "$lib/articles.tauri";

    let words: Word[] = $state([]);
    let ref: SentenceRef = $state({ article: "", index: 0 });
    let sentence_state: State = $state("loading");
    let no_articles = $state(false);

    async function new_sentence() {
        const next = await articles.randomSentence();
        no_articles = next === null;
        if (next === null) return [];
        ref = next;
        return await articles.getSentence(ref);
    }

    function mark_current_completed() {
        articles.markCompleted(ref).then();
    }
</script>

{#if no_articles}
    <p>There is nothing to practise yet. Import an Article first.</p>
{/if}
<div class="flex w-full h-full justify-start flex-col gap-20 {no_articles ? 'hidden' : ''}">
    <Sentence
        {words}
        {mark_current_completed}
        {new_sentence}
    />
</div>
