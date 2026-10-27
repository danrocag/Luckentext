<script lang="ts">
    import Sentence, { type State } from "$lib/components/Sentence.svelte";
    import { type Word } from "$lib/words";
    import {
        get_sentence,
        mark_completed,
        random_sentence,
        type SentenceRef,
    } from "$lib/db";

    let words: Word[] = $state([]);
    let ref: SentenceRef = $state({ article: "", index: 0 });
    let sentence_state: State = $state("loading");

    async function new_sentence() {
        const ref = await random_sentence();
        return await get_sentence(ref);
    }
    new_sentence()

    function mark_current_completed() {
        mark_completed(ref).then();
    }
</script>

<div class="flex w-full h-full justify-start flex-col gap-20">
    <Sentence
        {words}
        {mark_current_completed}
        {new_sentence}
    />
</div>
