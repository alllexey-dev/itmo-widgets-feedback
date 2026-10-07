<script lang="ts">
  import type { Idea } from "../lib/api";
  import IdeaCard from "./IdeaCard.svelte";

  // Below the form on narrow screens: the best-supported ideas in a row that scrolls sideways.
  let { items, total, onopen, onall }: { items: Idea[]; total: number; onopen: (id: number) => void; onall: () => void } = $props();
</script>

<section class="strip" aria-labelledby="strip-title">
  <div class="head">
    <h2 id="strip-title" class="m3-title-medium">Идеи, за которые голосуют</h2>
    <button class="m3-btn text" onclick={onall}>Все · {total}</button>
  </div>
  <ul class="row">
    {#each items as it, i (it.id)}
      <li><IdeaCard idea={it} top={i === 0 && it.ups - it.downs > 0} onopen={() => onopen(it.id)} /></li>
    {/each}
  </ul>
</section>

<style>
  .strip {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  h2 {
    margin: 0;
  }
  .row {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: min(280px, 78vw);
    gap: 12px;
    margin: 0 -16px;
    padding: 4px 16px 12px;
    list-style: none;
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding: 0 16px;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }
  .row::-webkit-scrollbar {
    display: none;
  }
  li {
    scroll-snap-align: start;
    display: grid;
  }
</style>
