<script lang="ts">
  import { Icon } from "@alllexey/ui";
  import type { IdeaStatus } from "../lib/api";
  import { ideaStatusLabels } from "../lib/labels";

  let { status }: { status: IdeaStatus } = $props();
  const s = $derived(ideaStatusLabels[status]);
</script>

<span class="m3-pill {s.tone}"><Icon name={s.icon} size={16} />{s.label}</span>
