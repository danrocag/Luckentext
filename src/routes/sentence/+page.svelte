<script lang="ts">
    import { invoke } from "@tauri-apps/api/core";
    import Sentence, {type State} from "$lib/components/Sentence.svelte";
    import {type Word} from "$lib/words"

    let words: Word[] = $state([]);
    let sentence_state: State = $state("loading")
    
    invoke<Word[]>("sentence").then(result => {
        words= result;
        sentence_state = "hidden";
    })
</script>

<div class="flex w-full h-full justify-start flex-col gap-20">
    <h1 class="text-6xl text-balance">Test</h1>

    <Sentence {words} {sentence_state}/>
</div>