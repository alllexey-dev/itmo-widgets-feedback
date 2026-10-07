<script lang="ts">
  import { EmptyState, LoadingIndicator, TopBar } from "@alllexey/ui";
  import { onMount } from "svelte";
  import AllIdeasDialog from "../components/AllIdeasDialog.svelte";
  import FeedbackForm from "../components/FeedbackForm.svelte";
  import IdeaCloud, { CLOUD_MIN_WIDTH } from "../components/IdeaCloud.svelte";
  import IdeaDialog from "../components/IdeaDialog.svelte";
  import IdeaStrip from "../components/IdeaStrip.svelte";
  import { api, type Meta } from "../lib/api";
  import { readLaunchContext } from "../lib/context";
  import { ideas } from "../lib/ideas.svelte";
  import { theme } from "../lib/theme";

  const launch = readLaunchContext(location.search);
  let meta = $state<Meta | null>(null);
  let metaFailed = $state(false);
  let width = $state(typeof window === "undefined" ? 0 : window.innerWidth);
  let openId = $state<number | null>(null);
  let listOpen = $state(false);

  const opened = $derived(openId === null ? undefined : ideas.byId(openId));
  const wide = $derived(width >= CLOUD_MIN_WIDTH);

  async function loadMeta() {
    metaFailed = false;
    try {
      meta = await api<Meta>("/api/meta");
    } catch {
      metaFailed = true;
    }
  }

  function open(id: number) {
    listOpen = false;
    openId = id;
  }

  onMount(() => {
    void loadMeta();
    void ideas.load();
  });
</script>

<svelte:window bind:innerWidth={width} />

<TopBar brand="ITMO.Widgets" subtitle="Обратная связь" icon="widgets" brandHref="https://widgets.alllexey.dev" {theme}>
  {#snippet actions()}
    {#if ideas.items.length > 0}
      <button class="m3-btn tonal small" onclick={() => (listOpen = true)}>Идеи · {ideas.items.length}</button>
    {/if}
  {/snippet}
</TopBar>

{#if wide && ideas.items.length > 0}
  <IdeaCloud items={ideas.items} paused={listOpen || openId !== null} onopen={open} />
{/if}

<main class="center">
  <div class="hero">
    <h1 class="m3-headline-medium">Расскажите, что улучшить</h1>
    <p class="m3-body-large m3-muted">
      Мы переписываем ITMO.Widgets на Kotlin Multiplatform и готовим версию для iPhone. Сообщите о проблеме, предложите
      идею или поддержите чужую — это помогает решить, что войдёт в новую версию.
    </p>
  </div>

  <section class="m3-card form-card" aria-label="Форма обратной связи">
    {#if meta}
      <FeedbackForm {meta} {launch} onshowideas={() => (listOpen = true)} />
    {:else if metaFailed}
      <EmptyState error title="Не удалось загрузить форму" text="Проверьте интернет и попробуйте ещё раз">
        <button class="m3-btn tonal" onclick={loadMeta}>Повторить</button>
      </EmptyState>
    {:else}
      <div class="loading"><LoadingIndicator label="Загружаем форму" /></div>
    {/if}
  </section>

  {#if !wide && ideas.items.length > 0}
    <IdeaStrip items={ideas.items.slice(0, 8)} total={ideas.items.length} onopen={open} onall={() => (listOpen = true)} />
  {/if}

  <footer class="m3-body-small m3-muted">
    <a href="https://widgets.alllexey.dev">Сайт ITMO.Widgets</a>
    <span aria-hidden="true">·</span>
    <a href="https://widgets.alllexey.dev/privacy.html">Конфиденциальность</a>
  </footer>
</main>

{#if listOpen}
  <AllIdeasDialog items={ideas.items} onopen={open} onclose={() => (listOpen = false)} />
{/if}
{#if opened}
  <IdeaDialog idea={opened} onclose={() => (openId = null)} />
{/if}

<style>
  .center {
    position: relative;
    z-index: 2;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 24px;
    width: min(600px, 100%);
    margin: 0 auto;
    padding: 8px max(16px, env(safe-area-inset-right)) calc(32px + env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  }
  .hero {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 4px 0;
  }
  .hero h1,
  .hero p {
    margin: 0;
  }
  .form-card {
    padding: 24px;
  }
  @media (max-width: 520px) {
    .form-card {
      padding: 20px 16px;
    }
  }
  .loading {
    display: grid;
    place-items: center;
    min-height: 320px;
  }
  footer {
    display: flex;
    justify-content: center;
    gap: 8px;
  }
  footer a {
    color: inherit;
  }
</style>
