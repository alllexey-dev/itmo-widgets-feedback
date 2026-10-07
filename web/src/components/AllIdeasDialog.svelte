<script lang="ts">
  import { ButtonGroup, Dialog, EmptyState, VoteButtons, type GroupOption } from "@alllexey/ui";
  import type { Idea } from "../lib/api";
  import { score } from "../lib/votes";
  import StatusPill from "./StatusPill.svelte";
  import { ideas } from "../lib/ideas.svelte";

  // Every published idea with sorting; a row opens the same details dialog as a card.
  let { items, onopen, onclose }: { items: Idea[]; onopen: (id: number) => void; onclose: () => void } = $props();

  type Order = "top" | "new" | "done";
  const orders: GroupOption<Order>[] = [
    { value: "top", label: "Популярные" },
    { value: "new", label: "Новые" },
    { value: "done", label: "Сделано" },
  ];
  let order = $state<Order>("top");
  // Sorted once per order change, so rows do not jump under the pointer while people vote.
  let frozen = $state<number[]>([]);

  $effect(() => {
    const list = $state.snapshot(items) as Idea[];
    const pick = order === "done" ? list.filter((i) => i.status === "done") : list.filter((i) => i.status !== "done");
    pick.sort(order === "new" ? (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) : (a, b) => score(b) - score(a));
    frozen = pick.map((i) => i.id);
    // Re-sort only when the order or the set of ideas changes, not on every vote.
    void order;
    void items.length;
  });
  const rows = $derived(frozen.map((id) => items.find((i) => i.id === id)).filter((i): i is Idea => !!i));
</script>

<Dialog title="Идеи" text="Голосуйте за то, что нужно вам: это помогает решить, что делать дальше" icon="lightbulb" wide {onclose}>
  <ButtonGroup options={orders} bind:value={order} small label="Порядок" />
  {#if rows.length === 0}
    <EmptyState
      title={order === "done" ? "Пока ничего не сделано" : "Идей пока нет"}
      text={order === "done" ? "Здесь появятся идеи, которые уже вошли в приложение" : "Предложите первую — форма прямо под этим окном"}
      icon="lightbulb"
    />
  {:else}
    <ul class="list">
      {#each rows as it (it.id)}
        <li class="row">
          <button class="open" onclick={() => onopen(it.id)}>
            <StatusPill status={it.status} />
            <span class="m3-title-medium title">{it.title}</span>
            {#if it.body}<span class="m3-body-medium m3-muted body">{it.body}</span>{/if}
          </button>
          <VoteButtons up={it.ups} down={it.downs} value={it.myVote} onchange={(v) => ideas.vote(it.id, v)} />
        </li>
      {/each}
    </ul>
  {/if}
  {#snippet actions()}
    <button class="m3-btn text" onclick={onclose}>Закрыть</button>
  {/snippet}
</Dialog>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 8px 8px 0;
    border-radius: var(--md-shape-lg);
    background: var(--md-surface-container);
  }
  .open {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 8px 4px 8px 16px;
    border: none;
    background: none;
    color: inherit;
    text-align: left;
    cursor: pointer;
    border-radius: inherit;
  }
  .open:focus-visible {
    outline: 3px solid var(--md-secondary);
    outline-offset: 2px;
  }
  .title,
  .body {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  @media (max-width: 520px) {
    .row {
      flex-direction: column;
      align-items: stretch;
      padding: 0 0 12px;
    }
    .row :global(.m3-vote) {
      margin-left: 16px;
    }
  }
</style>
