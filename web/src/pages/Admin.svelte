<script lang="ts">
  import { EmptyState, Icon, LoadingIndicator, LoadingOverlay, Page, Shape, Switch, ConfirmDialog, TopBar, snackbars, ButtonGroup, type GroupOption } from "@alllexey/ui";
  import { onMount } from "svelte";
  import IdeaEditor from "../components/admin/IdeaEditor.svelte";
  import SubmissionDialog from "../components/admin/SubmissionDialog.svelte";
  import StatusPill from "../components/StatusPill.svelte";
  import { ApiError, type Idea, type Kind, type Submission, type SubmissionStatus } from "../lib/api";
  import { moderation, type IdeaDraft, type SubmissionFilter } from "../lib/admin";
  import { plural, when } from "../lib/format";
  import { kindLabels, submissionStatusLabels } from "../lib/labels";
  import { theme } from "../lib/theme";
  import { score } from "../lib/votes";

  type Tab = "submissions" | "ideas";
  let tab = $state<Tab>("submissions");
  let access = $state<"checking" | "ok" | "denied" | "error">("checking");

  let filter = $state<SubmissionFilter>({ status: "new", kind: "" });
  let submissions = $state<Submission[] | null>(null);
  let counts = $state<Partial<Record<SubmissionStatus, number>>>({});
  let submissionsLoading = $state(false);
  let submissionsFailed = $state(false);
  let openSubmission = $state<Submission | null>(null);

  let ideaList = $state<Idea[] | null>(null);
  let ideasFailed = $state(false);
  let editing = $state<{ idea?: Idea; draft?: Partial<IdeaDraft> } | null>(null);
  let deletingIdea = $state<Idea | null>(null);

  const statusFilters: { value: SubmissionStatus | ""; label: string }[] = [
    { value: "new", label: "Новые" },
    { value: "in_progress", label: "В работе" },
    { value: "done", label: "Готово" },
    { value: "rejected", label: "Отклонено" },
    { value: "", label: "Все" },
  ];
  const kindFilters: GroupOption<Kind | "">[] = [
    { value: "", label: "Все типы" },
    ...(Object.keys(kindLabels) as Kind[]).map((k) => ({ value: k, label: kindLabels[k].label, icon: kindLabels[k].icon })),
  ];
  const total = $derived(Object.values(counts).reduce((a, b) => a + (b ?? 0), 0));

  async function loadSubmissions() {
    submissionsLoading = true;
    submissionsFailed = false;
    try {
      const res = await moderation.submissions(filter);
      submissions = res.submissions;
      counts = res.counts;
    } catch {
      submissionsFailed = true;
    } finally {
      submissionsLoading = false;
    }
  }

  async function loadIdeas() {
    ideasFailed = false;
    try {
      ideaList = (await moderation.ideas()).ideas;
    } catch {
      ideasFailed = true;
    }
  }

  function setFilter(next: Partial<SubmissionFilter>) {
    filter = { ...filter, ...next };
    void loadSubmissions();
  }

  function changed(s: Submission) {
    openSubmission = s;
    void loadSubmissions();
  }

  function deleted() {
    openSubmission = null;
    void loadSubmissions();
  }

  function publish(s: Submission) {
    openSubmission = null;
    editing = { draft: { title: s.title, body: s.body, status: "open", hidden: false, submissionId: s.id } };
  }

  function saved() {
    editing = null;
    void loadIdeas();
    void loadSubmissions();
  }

  async function toggleHidden(it: Idea, visible: boolean) {
    try {
      const updated = await moderation.updateIdea(it.id, { hidden: !visible });
      ideaList = (ideaList ?? []).map((i) => (i.id === it.id ? updated : i));
      snackbars.show(visible ? "Идея снова на сайте" : "Идея скрыта с сайта");
    } catch {
      snackbars.error("Не удалось изменить видимость");
      void loadIdeas();
    }
  }

  async function removeIdea(it: Idea) {
    deletingIdea = null;
    try {
      await moderation.deleteIdea(it.id);
      snackbars.show("Идея удалена");
      void loadIdeas();
      void loadSubmissions();
    } catch {
      snackbars.error("Не удалось удалить идею");
    }
  }

  onMount(async () => {
    try {
      await moderation.me();
      access = "ok";
      void loadSubmissions();
      void loadIdeas();
    } catch (e) {
      access = e instanceof ApiError && e.status === 403 ? "denied" : "error";
    }
  });
</script>

<TopBar brand="ITMO.Widgets" subtitle="Модерация обратной связи" icon="widgets" brandHref="/admin" {theme}>
  {#snippet actions()}
    <a class="m3-btn text small" href="/" target="_blank" rel="noopener">Открыть форму</a>
  {/snippet}
</TopBar>

<Page width={1100}>
  {#if access === "checking"}
    <div class="center"><LoadingIndicator label="Проверяем доступ" /></div>
  {:else if access === "denied"}
    <EmptyState error title="Нет доступа" text="Модерация доступна только администраторам alllexey.dev" />
  {:else if access === "error"}
    <EmptyState error title="Не удалось связаться с сервером" text="Попробуйте обновить страницу">
      <button class="m3-btn tonal" onclick={() => location.reload()}>Обновить</button>
    </EmptyState>
  {:else}
    <div class="m3-tabs" role="tablist">
      <button role="tab" aria-selected={tab === "submissions"} class:active={tab === "submissions"} onclick={() => (tab = "submissions")}>
        Обращения{#if counts.new}<span class="m3-pill primary">{counts.new}</span>{/if}
      </button>
      <button role="tab" aria-selected={tab === "ideas"} class:active={tab === "ideas"} onclick={() => (tab = "ideas")}>
        Идеи{#if ideaList}<span class="m3-pill neutral">{ideaList.length}</span>{/if}
      </button>
    </div>

    {#if tab === "submissions"}
      <div class="filters">
        <div class="chips" role="group" aria-label="Статус">
          {#each statusFilters as f}
            <button class="m3-chip" class:selected={filter.status === f.value} aria-pressed={filter.status === f.value} onclick={() => setFilter({ status: f.value })}>
              {#if filter.status === f.value}<Icon name="check" />{/if}{f.label}
              <span class="count">{f.value ? (counts[f.value] ?? 0) : total}</span>
            </button>
          {/each}
        </div>
        <ButtonGroup options={kindFilters} value={filter.kind} small label="Тип" onchange={(kind) => setFilter({ kind })} />
      </div>

      {#if submissions === null && submissionsFailed}
        <EmptyState error title="Не удалось загрузить обращения">
          <button class="m3-btn tonal" onclick={loadSubmissions}>Повторить</button>
        </EmptyState>
      {:else if submissions === null}
        <div class="center"><LoadingIndicator /></div>
      {:else}
        <LoadingOverlay loading={submissionsLoading}>
          {#if submissions.length === 0}
            <EmptyState title="Здесь пусто" text={filter.status === "new" ? "Новых обращений нет" : "Ничего не нашлось с такими фильтрами"} icon="inbox" />
          {:else}
            <div class="m3-segmented">
              {#each submissions as s (s.id)}
                <button class="m3-list-item" onclick={() => (openSubmission = s)}>
                  <span class="lead">
                    <Shape shape={s.kind === "bug" ? "softBurst" : s.kind === "idea" ? "sunny" : "cookie9"} size={40}
                      color="var(--md-secondary-container)" fg="var(--md-on-secondary-container)"><Icon name={kindLabels[s.kind].icon} size={20} /></Shape>
                  </span>
                  <span class="main">
                    <span class="headline">{s.title}</span>
                    <span class="support">{s.body}</span>
                  </span>
                  <span class="trail">
                    <span class="m3-pill {submissionStatusLabels[s.status].tone}">{submissionStatusLabels[s.status].label}</span>
                    {#if s.attachments.length}
                      <span class="files" title="{s.attachments.length} {plural(s.attachments.length, ['файл', 'файла', 'файлов'])}"><Icon name="image" size={16} />{s.attachments.length}</span>
                    {/if}
                    <span class="when">№{s.id} · {when(s.createdAt)}</span>
                  </span>
                </button>
              {/each}
            </div>
          {/if}
        </LoadingOverlay>
      {/if}
    {:else}
      <div class="ideas-head">
        <p class="m3-body-medium m3-muted">Опубликованные идеи видны на сайте, за них голосуют. Скрытые видны только здесь.</p>
        <button class="m3-btn" onclick={() => (editing = {})}><Icon name="add" />Новая идея</button>
      </div>
      {#if ideaList === null && ideasFailed}
        <EmptyState error title="Не удалось загрузить идеи"><button class="m3-btn tonal" onclick={loadIdeas}>Повторить</button></EmptyState>
      {:else if ideaList === null}
        <div class="center"><LoadingIndicator /></div>
      {:else if ideaList.length === 0}
        <EmptyState title="Идей пока нет" text="Опубликуйте идею из обращения или создайте свою" icon="lightbulb" />
      {:else}
        <div class="m3-segmented">
          {#each ideaList as it (it.id)}
            <div class="m3-list-item idea" class:hidden={it.hidden}>
              <button class="main open" onclick={() => (editing = { idea: it })}>
                <span class="headline">{it.title}</span>
                <span class="support">
                  {it.ups} за · {it.downs ?? 0} против · счёт {score(it)}{#if it.submissionId} · из обращения №{it.submissionId}{/if}
                </span>
              </button>
              <span class="trail controls">
                {#if (it.downs ?? 0) > it.ups}<span class="m3-pill warn" title="Дизлайков больше, чем лайков">Больше против</span>{/if}
                <StatusPill status={it.status} />
                <Switch checked={!it.hidden} label="Показывать на сайте" onchange={(v) => toggleHidden(it, v)} />
                <button class="m3-icon-btn" aria-label="Изменить «{it.title}»" title="Изменить" onclick={() => (editing = { idea: it })}><Icon name="edit" size={20} /></button>
                <button class="m3-icon-btn" aria-label="Удалить «{it.title}»" title="Удалить" onclick={() => (deletingIdea = it)}><Icon name="delete" size={20} /></button>
              </span>
            </div>
          {/each}
        </div>
      {/if}
    {/if}
  {/if}
</Page>

{#if openSubmission}
  <SubmissionDialog submission={openSubmission} onchanged={changed} ondeleted={deleted} onpublish={publish} onclose={() => (openSubmission = null)} />
{/if}
{#if editing}
  <IdeaEditor idea={editing.idea} draft={editing.draft} onsaved={saved} onclose={() => (editing = null)} />
{/if}
{#if deletingIdea}
  {@const it = deletingIdea}
  <ConfirmDialog
    danger
    title="Удалить идею?"
    text="«{it.title}» исчезнет с сайта вместе с голосами ({it.ups + (it.downs ?? 0)}). Чтобы просто убрать её с сайта, выключите показ."
    confirmLabel="Удалить"
    onconfirm={() => removeIdea(it)}
    oncancel={() => (deletingIdea = null)}
  />
{/if}

<style>
  .center {
    display: grid;
    place-items: center;
    min-height: 240px;
  }
  .m3-tabs {
    margin-bottom: 16px;
  }
  .m3-tabs .m3-pill {
    height: 20px;
    padding: 0 8px;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .trail {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }
  .files {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .when {
    white-space: nowrap;
  }
  .ideas-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    margin-bottom: 16px;
  }
  .ideas-head p {
    margin: 0;
  }
  .idea.hidden .headline {
    color: var(--md-on-surface-variant);
  }
  .open {
    border: none;
    background: none;
    color: inherit;
    text-align: left;
    padding: 0;
    cursor: pointer;
    font: inherit;
  }
  .controls {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }
  @media (max-width: 640px) {
    .idea {
      flex-wrap: wrap;
    }
    .controls {
      width: 100%;
      justify-content: flex-end;
    }
  }
</style>
