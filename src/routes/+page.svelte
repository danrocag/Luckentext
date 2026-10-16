<script lang="ts">
  import { Button } from "$lib/components/ui/button/index.js";
  import * as Attachment from "$lib/components/ui/attachment/index.js";
  import File from "@lucide/svelte/icons/file";
  import { open } from '@tauri-apps/plugin-dialog';
  import { readDeclFile, type Decl } from "$lib/decl"
    import { appDataDir } from "@tauri-apps/api/path";

  type SourceFile = {
    title: string;
    path: string;
    origin: string;
  };
  let source_files = $state<SourceFile[]>([
    {
      title: "Franz Kafka",
      path: "",
      origin: "Wikipedia"
    }
  ]);

  async function add_file() {
    let appdata = await appDataDir();
    console.log(appdata)
    const fpath = await open({
      multiple: false,
      directory: false,
      filters: [{
        name: "Declination File",
        extensions: ["decl"]
      }]
    });
    if (typeof fpath === "string") {
      const decl: Decl = await readDeclFile(fpath);
      
    }
  }
</script>

<div class="flex flex-col gap-4">
  <Button onclick={add_file}>Add File</Button>
  <div class="grid">
    {#each source_files as file}
      <Attachment.Root>
        <Attachment.Media>
          <File />
        </Attachment.Media>
        <Attachment.Content>
          <Attachment.Title>{file.title}</Attachment.Title>
          <Attachment.Description>Origin: {file.origin}</Attachment.Description>
        </Attachment.Content>
      </Attachment.Root>
    {/each}
  </div>
</div>
