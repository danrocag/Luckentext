<script lang="ts">
	import './layout.css';
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
  	import AppSidebar from "$lib/app-sidebar.svelte";
	import { Toaster } from "$lib/components/ui/sonner/index.js";

	const { children } = $props();
</script>

<Sidebar.Provider>
  <AppSidebar />
  <main class="m-5">
    {@render children?.()}
  </main>
</Sidebar.Provider>
<!-- The app has no dark mode switch yet, so mode-watcher is not set up. -->
<Toaster theme="light" />
