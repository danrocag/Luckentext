<script lang="ts">
  import { Button } from "$lib/components/ui/button/index.js";
  import * as Attachment from "$lib/components/ui/attachment/index.js";
  import File from "@lucide/svelte/icons/file";
  import Trash2 from "@lucide/svelte/icons/trash-2";
  import { type ArticleMetadata } from "$lib/articles";
  import { articles, importDeclFile, pickDeclFile } from "$lib/articles.tauri";
  import { messageOf } from "$lib/notices";
  import { notices } from "$lib/notices.tauri";

  let source_files = $state<ArticleMetadata[]>([]);
  let unreadable = $state(0);

  function report(e: unknown) {
    notices.error(messageOf(e));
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
      const fpath = await pickDeclFile();
      if (fpath === null) return; // the learner cancelled the dialog
      try {
        await importDeclFile(fpath);
      } finally {
        // Also after a failure: a replacement may have been written only in part.
        await refresh();
      }
    } catch (e: unknown) {
      report(e);
    }
  }

  async function delete_article(article: ArticleMetadata) {
    try {
      if (!(await notices.confirm(`Delete "${article.title}"? Your progress on it is deleted too.`))) return;
      try {
        await articles.deleteArticle(article.ref);
      } finally {
        // Also after a failure: the Progress may be gone though the Article stayed.
        await refresh();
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
        <Attachment.Actions>
          <Attachment.Action title="Delete" onclick={() => delete_article(file)}>
            <Trash2 />
          </Attachment.Action>
        </Attachment.Actions>
      </Attachment.Root>
    {/each}
  </div>
</div>
