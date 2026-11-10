<script lang="ts">
  import { Button } from "$lib/components/ui/button/index.js";
  import * as Attachment from "$lib/components/ui/attachment/index.js";
  import File from "@lucide/svelte/icons/file";
  import { open } from "@tauri-apps/plugin-dialog";
  import { type ArticleMetadata } from "$lib/articles";
  import { articles, importDeclFile } from "$lib/articles.tauri";
  import { message } from "@tauri-apps/plugin-dialog";

  let source_files = $state<ArticleMetadata[]>([]);
  let unreadable = $state(0);

  function report(e: unknown) {
    if (e instanceof Error) {
      message(e.message);
    } else {
      message("Unknown exception thrown");
    }
  }

  async function refresh() {
    try {
      const listing = await articles.listArticles();
      source_files = listing.articles;
      unreadable = listing.unreadable;
    } catch (e: unknown) {
      report(e);
    }
  }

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
        await importDeclFile(fpath);
        await refresh();
      } else {
        throw "Failed to open file";
      }
    } catch (e: unknown) {
      report(e);
    }
  }

  refresh();
</script>

<div class="flex flex-col gap-4">
  <div class="flex flex-row">
    <Button onclick={add_file_from_dialog}>Add File</Button>
    <Button onclick={refresh}>Refresh</Button>
  </div>
  {#if unreadable > 0}
    <p>
      {unreadable === 1
        ? "1 article could not be read and is not shown."
        : `${unreadable} articles could not be read and are not shown.`}
    </p>
  {/if}
  <div class="grid">
    {#each source_files as file (file.ref)}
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
