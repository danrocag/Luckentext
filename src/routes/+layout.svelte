<script lang="ts">
	import './layout.css';
	import * as Sidebar from "$lib/components/ui/sidebar/index.js";
  	import AppSidebar from "$lib/app-sidebar.svelte";
	
	const { children } = $props();
</script>

<Sidebar.Provider>
  <AppSidebar />
  <main class="m-5">
    {@render children?.()}
  </main>
</Sidebar.Provider>
