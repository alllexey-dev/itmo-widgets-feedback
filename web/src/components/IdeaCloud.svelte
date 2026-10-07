<script module lang="ts">
  /** Narrower than this, the lanes beside the form are too thin for cards and the strip takes over. */
  export const CLOUD_MIN_WIDTH = 1180;
</script>

<script lang="ts">
  import { fade, scale } from "svelte/transition";
  import { backOut } from "svelte/easing";
  import type { Idea } from "../lib/api";
  import IdeaCard from "./IdeaCard.svelte";

  // Published ideas drift in the free space on both sides of the form. When there are more ideas than
  // places, one card at a time gives its place to the next idea. Hovering, focusing or an open dialog
  // (`paused`) stops the rotation; the pointer adds a slight parallax.
  let { items, paused = false, onopen }: { items: Idea[]; paused?: boolean; onopen: (id: number) => void } = $props();

  const CENTER = 660;
  const TOP = 96;
  const ROTATE_EVERY = 8000;
  // Fixed per-slot variety, so the layout is calm and the same on every visit.
  const jitter = [
    { x: 0.15, y: 0.1, tilt: -2.5, depth: 1.2, drift: 11 },
    { x: 0.7, y: 0.3, tilt: 2, depth: 0.8, drift: 13 },
    { x: 0.75, y: 0.45, tilt: 1.5, depth: 1, drift: 12 },
    { x: 0.2, y: 0.15, tilt: -1.5, depth: 1.4, drift: 10 },
    { x: 0.05, y: 0.35, tilt: 2.5, depth: 0.9, drift: 14 },
    { x: 0.55, y: 0.05, tilt: -2, depth: 1.1, drift: 12.5 },
    { x: 0.4, y: 0.4, tilt: -1, depth: 1.3, drift: 11.5 },
    { x: 0.6, y: 0.2, tilt: 1, depth: 0.7, drift: 13.5 },
  ];

  let width = $state(0);
  let height = $state(0);
  let shown = $state<number[]>([]);
  let held = $state(new Set<number>());
  let mx = $state(0);
  let my = $state(0);
  let cursor = 0;
  let nextSlot = 0;

  const lane = $derived((width - CENTER) / 2);
  const cardWidth = $derived(Math.round(Math.min(300, Math.max(220, lane - 72))));
  const perSide = $derived(Math.max(1, Math.min(4, Math.floor((height - TOP - 24) / 220))));
  const capacity = $derived(Math.min(items.length, perSide * 2));
  const reduced = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Keep the cards that are still published, fill free places with the best-supported ideas.
  $effect(() => {
    const ids = new Set(items.map((i) => i.id));
    const kept = shown.filter((id) => ids.has(id)).slice(0, capacity);
    for (const it of items) {
      if (kept.length >= capacity) break;
      if (!kept.includes(it.id)) kept.push(it.id);
    }
    if (kept.join() !== shown.join()) shown = kept;
  });

  $effect(() => {
    if (paused || reduced || items.length <= capacity) return;
    const timer = setInterval(rotate, ROTATE_EVERY);
    return () => clearInterval(timer);
  });

  function rotate() {
    if (document.hidden || held.size > 0) return;
    const waiting = items.filter((i) => !shown.includes(i.id));
    if (waiting.length === 0) return;
    const slot = nextSlot++ % shown.length;
    const incoming = waiting[cursor++ % waiting.length];
    shown = shown.map((id, i) => (i === slot ? incoming.id : id));
  }

  function hold(slot: number, on: boolean) {
    const next = new Set(held);
    if (on) next.add(slot);
    else next.delete(slot);
    held = next;
  }

  function place(slot: number) {
    const side = slot % 2;
    const row = Math.floor(slot / 2);
    const j = jitter[slot % jitter.length];
    const rowHeight = (height - TOP - 24) / perSide;
    const room = Math.max(0, lane - cardWidth - 48);
    const x = side === 0 ? 24 + room * j.x : width - lane + 24 + room * (1 - j.x);
    const y = TOP + row * rowHeight + Math.max(0, rowHeight - 200) * j.y;
    return { ...j, x, y };
  }

  function track(e: PointerEvent) {
    if (!fine || reduced) return;
    mx = (e.clientX / width) * 2 - 1;
    my = (e.clientY / height) * 2 - 1;
  }

  const byId = (id: number) => items.find((i) => i.id === id);
  const enter = (node: Element) => scale(node, { start: 0.7, duration: reduced ? 0 : 650, easing: backOut });
  const leave = (node: Element) => fade(node, { duration: reduced ? 0 : 250 });
</script>

<svelte:window bind:innerWidth={width} bind:innerHeight={height} onpointermove={track} />

{#if width >= CLOUD_MIN_WIDTH}
  <div class="cloud" aria-label="Идеи пользователей" role="region">
    {#each shown as id, slot (slot)}
      {@const it = byId(id)}
      {@const p = place(slot)}
      {#if it}
        <div
          class="slot"
          style:width="{cardWidth}px"
          style:transform="translate({p.x - mx * p.depth * 14}px, {p.y - my * p.depth * 10}px)"
          onpointerenter={() => hold(slot, true)}
          onpointerleave={() => hold(slot, false)}
          onfocusin={() => hold(slot, true)}
          onfocusout={() => hold(slot, false)}
          role="presentation"
        >
          {#key id}
            <div class="float" style:--tilt="{p.tilt}deg" style:--drift="{p.drift}s" style:--delay="{-slot * 1.7}s" in:enter out:leave>
              <IdeaCard idea={it} top={it.id === items[0]?.id && it.ups - it.downs > 0} onopen={() => onopen(it.id)} />
            </div>
          {/key}
        </div>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .cloud {
    position: fixed;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    overflow: hidden;
  }
  .slot {
    position: absolute;
    top: 0;
    left: 0;
    display: grid;
    pointer-events: auto;
    transition: transform 0.9s var(--md-effects-default);
  }
  .slot > .float {
    grid-area: 1 / 1;
  }
  .float {
    rotate: var(--tilt);
    animation: drift var(--drift) ease-in-out var(--delay) infinite alternate;
    transition:
      rotate 0.5s var(--md-spring-default),
      scale 0.5s var(--md-spring-default),
      filter 0.3s var(--md-effects-default);
    filter: drop-shadow(0 6px 14px rgb(0 0 0 / 0.08));
  }
  .slot:hover .float,
  .slot:focus-within .float {
    rotate: 0deg;
    scale: 1.04;
    animation-play-state: paused;
    filter: drop-shadow(0 10px 22px rgb(0 0 0 / 0.14));
  }
  @keyframes drift {
    0% {
      translate: 0 0;
    }
    35% {
      translate: 6px -10px;
    }
    70% {
      translate: -5px -4px;
    }
    100% {
      translate: 3px 8px;
    }
  }
</style>
