<script lang="ts">
    import { Button } from "$lib/components/ui/button/index.js";
    import { Input } from "$lib/components/ui/input/index.js";
    import { message } from "@tauri-apps/plugin-dialog";
    import { toast } from "svelte-sonner";
    import { settings } from "$lib/settings.tauri";

    let apiKey = $state("");
    let model = $state("");
    let showKey = $state(false);
    let loaded = $state(false);

    async function load() {
        ({ apiKey, model } = await settings.load());
        loaded = true;
    }

    async function save(event: SubmitEvent) {
        event.preventDefault();
        try {
            await settings.save({ apiKey, model });
            // Show what was stored: the key trimmed, a blank model as the default.
            await load();
            toast.success("Settings saved");
        } catch (e: unknown) {
            message(e instanceof Error ? e.message : "The settings could not be saved.");
        }
    }

    load();
</script>

<form class="flex flex-col gap-6 max-w-xl" onsubmit={save}>
    <div class="flex flex-col gap-2">
        <label for="api-key">OpenRouter API key</label>
        <div class="flex gap-2">
            <Input
                id="api-key"
                type={showKey ? "text" : "password"}
                autocomplete="off"
                spellcheck={false}
                disabled={!loaded}
                bind:value={apiKey}
            />
            <Button
                type="button"
                variant="outline"
                aria-pressed={showKey}
                onclick={() => (showKey = !showKey)}
            >
                {showKey ? "Hide" : "Show"}
            </Button>
        </div>
    </div>

    <div class="flex flex-col gap-2">
        <label for="model">Model</label>
        <Input id="model" type="text" autocomplete="off" spellcheck={false} disabled={!loaded} bind:value={model} />
    </div>

    <div>
        <Button type="submit" disabled={!loaded}>Save</Button>
    </div>
</form>
