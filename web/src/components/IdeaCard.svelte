<script lang="ts">
  import { Icon, Shape, VoteButtons, type ShapeName } from "@alllexey/ui";
  import type { Idea } from "../lib/api";
  import { ideaStatusLabels } from "../lib/labels";
  import StatusPill from "./StatusPill.svelte";
  import { ideas } from "../lib/ideas.svelte";

  // One idea: status, title, votes. The corner shape morphs for a moment when the user votes.
  let { idea, top = false, onopen }: { idea: Idea; top?: boolean; onopen: () => void } = $props();

  let reaction = $state<ShapeName | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const resting: ShapeName = $derived(top ? "sunny" : "cookie9");

  function vote(value: -1 | 0 | 1) {
    void ideas.vote(idea.id, value);
    clearTimeout(timer);
    reaction = value === 1 ? "burst" : value === -1 ? "pentagon" : "circle";
    timer = setTimeout(() => (reaction = null), 700);
  }
  $effect(() => () => clearTimeout(timer));
</script>

<article class="card" class:top>
  <button class="open" onclick={onopen} aria-label={`Подробнее: ${idea.title}`}></button>
  <div class="head">
    <Shape
      shape={reaction ?? resting}
      size={36}
      color={top ? "var(--md-primary-container)" : "var(--md-secondary-container)"}
      fg={top ? "var(--md-on-primary-container)" : "var(--md-on-secondary-container)"}
    >
      <Icon name={top ? "kid_star" : ideaStatusLabels[idea.status].icon} size={20} />
    </Shape>
    <StatusPill status={idea.status} />
  </div>
  <h3 class="m3-title-medium">{idea.title}</h3>
  {#if idea.body}<p class="m3-body-medium m3-muted">{idea.body}</p>{/if}
  <div class="foot">
    <VoteButtons up={idea.ups} down={idea.downs} value={idea.myVote} onchange={vote} />
  </div>
</article>

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    border-radius: var(--md-shape-xl);
    background: var(--md-surface-container-low);
    box-shadow: inset 0 0 0 1px var(--md-outline-variant);
    transition:
      border-radius 0.45s var(--md-spring-default),
      background 0.2s var(--md-effects-default);
  }
  .card.top {
    background: var(--md-surface-container);
  }
  /* The whole card opens the details; the vote buttons sit above this layer. */
  .open {
    position: absolute;
    inset: 0;
    border: none;
    background: none;
    border-radius: inherit;
    cursor: pointer;
  }
  .open:focus-visible {
    outline: 3px solid var(--md-secondary);
    outline-offset: 2px;
  }
  @media (hover: hover) {
    .card:hover {
      border-radius: var(--md-shape-lg);
      background: var(--md-surface-container);
    }
  }
  .head,
  .foot {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    pointer-events: none;
  }
  .foot :global(.m3-vote) {
    pointer-events: auto;
  }
  h3,
  p {
    position: relative;
    margin: 0;
    pointer-events: none;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  h3 {
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  p {
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
