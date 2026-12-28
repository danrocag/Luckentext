<script lang="ts">
	import './layout.css';
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
  	import AppSidebar from "$lib/app-sidebar.svelte";
	import { Toaster } from "$lib/components/ui/sonner/index.js";

	const { children } = $props();
</script>

<Sidebar.Provider>
  <AppSidebar />
  <main class="m-5 overflow-y-scroll">
    {@render children?.()}
  </main>
</Sidebar.Provider>
<Toaster theme="light" />
