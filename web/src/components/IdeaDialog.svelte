<script lang="ts">
  import { Dialog, VoteButtons } from "@alllexey/ui";
  import type { Idea } from "../lib/api";
  import { when } from "../lib/format";
  import { ideaStatusLabels } from "../lib/labels";
  import StatusPill from "./StatusPill.svelte";
  import { ideas } from "../lib/ideas.svelte";

  let { idea, onclose }: { idea: Idea; onclose: () => void } = $props();
</script>

<Dialog title={idea.title} icon={ideaStatusLabels[idea.status].icon} shape="cookie12" {onclose}>
  <div class="meta">
    <StatusPill status={idea.status} />
    <span class="m3-body-small m3-muted">Опубликована {when(idea.createdAt)}</span>
  </div>
  {#if idea.body}<p class="body m3-body-large">{idea.body}</p>{/if}
  <div class="vote">
    <VoteButtons up={idea.ups} down={idea.downs} value={idea.myVote} large onchange={(v) => ideas.vote(idea.id, v)} />
    <span class="m3-body-small m3-muted">Голоса помогают решить, что делать в первую очередь</span>
  </div>
  {#snippet actions()}
    <button class="m3-btn text" onclick={onclose}>Закрыть</button>
  {/snippet}
</Dialog>

<style>
  .meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
  }
  .body {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .vote {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
</style>
