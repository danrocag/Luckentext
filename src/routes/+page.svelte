<script lang="ts">
  import { Button } from "$lib/components/ui/button/index.js";
  import * as Attachment from "$lib/components/ui/attachment/index.js";
  import File from "@lucide/svelte/icons/file";
  import { open } from "@tauri-apps/plugin-dialog";
  import { type Decl, type ArticleMetadata, open_decl } from "$lib/decl";
  import { add_to_db, fetch_db_metadata } from "$lib/db";
  import { message } from "@tauri-apps/plugin-dialog";
  import { path } from "@tauri-apps/api";

  let source_files = $state<ArticleMetadata[]>([]);

  async function add_file_from_dialog() {
    try {
      const fpath = await open({
        multiple: false,
        directory: false,
        filters: [
          {
            name: "Declination File",
            extensions: ["decl"],
          },
        ],
      });
      if (typeof fpath == "string") {
        const decl = await open_decl(fpath);
        const filename = await path.basename(fpath);
        add_to_db(filename, decl);
      } else {
        throw "Failed to open file";
      }
    } catch (e: unknown) {
      if (e instanceof Error) {
        message(e.message);
      } else {
        message("Unknown exception thrown");
      }
    }
  }

  fetch_db_metadata().then((metadata) => source_files = metadata)
</script>

<div class="flex flex-col gap-4">
  <div class="flex flex-row">
    <Button onclick={add_file_from_dialog}>Add File</Button>
    <Button onclick={async (el) => (source_files = await fetch_db_metadata())}>Refresh</Button>
  </div>
  <div class="grid">
    {#each source_files as file}
      <Attachment.Root>
        <Attachment.Media>
          <File />
        </Attachment.Media>
        <Attachment.Content>
          <Attachment.Title>{file.title}</Attachment.Title>
          <Attachment.Description>Origin: {file.origin}, {Intl.NumberFormat("de-DE",{style: "percent"}).format(file.completed)}</Attachment.Description>
        </Attachment.Content>
      </Attachment.Root>
    {/each}
  </div>
</div>
