<script lang="ts">
 import SportsShoeIcon from "@lucide/svelte/icons/sport-shoe";
 import SettingsIcon from "@lucide/svelte/icons/settings";
 import Files from "@lucide/svelte/icons/files";
 import * as Sidebar from "$lib/components/ui/sidebar/index.js";
 
 // Menu items.
 const items = [
  {
   title: "Home",
   url: "/",
   icon: Files,
  },
    {
   title: "Sentence",
   url: "sentence",
   icon: SportsShoeIcon
  },
  {
   title: "Settings",
   url: "settings",
   icon: SettingsIcon,
  },
 ];
</script>
 
<Sidebar.Root>
 <Sidebar.Content>
  <Sidebar.Group>
   <Sidebar.GroupLabel>Application</Sidebar.GroupLabel>
   <Sidebar.GroupContent>
    <Sidebar.Menu>
     {#each items as item (item.title)}
      <Sidebar.MenuItem>
       <Sidebar.MenuButton>
        {#snippet child({ props })}
         <a href={item.url} {...props}>
          <item.icon />
          <span>{item.title}</span>
         </a>
        {/snippet}
       </Sidebar.MenuButton>
      </Sidebar.MenuItem>
     {/each}
    </Sidebar.Menu>
   </Sidebar.GroupContent>
  </Sidebar.Group>
 </Sidebar.Content>
</Sidebar.Root>