<script lang="ts">
  import { Snackbars } from "@alllexey/ui";
  import Public from "./pages/Public.svelte";

  // Two pages, no router: Caddy puts /admin behind Authelia, everything else is the public form.
  const admin = location.pathname === "/admin" || location.pathname.startsWith("/admin/");
</script>

{#if admin}
  {#await import("./pages/Admin.svelte") then { default: Admin }}
    <Admin />
  {/await}
{:else}
  <Public />
{/if}
<Snackbars />
