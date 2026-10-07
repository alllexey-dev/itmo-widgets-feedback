<script lang="ts">
  import { ButtonGroup, Dialog, snackbars, Switch, TextField, type GroupOption } from "@alllexey/ui";
  import { ApiError, type Idea, type IdeaStatus } from "../../lib/api";
  import { moderation, type IdeaDraft } from "../../lib/admin";
  import { ideaStatusLabels } from "../../lib/labels";

  // Create or edit a public idea. The public text is the moderator's: rewrite the user's words so nothing
  // personal gets published.
  let { idea, draft, onsaved, onclose }: {
    idea?: Idea;
    draft?: Partial<IdeaDraft>;
    onsaved: (idea: Idea) => void;
    onclose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  const start: Partial<IdeaDraft> = idea ?? draft ?? {};
  let title = $state(start.title ?? "");
  let body = $state(start.body ?? "");
  let status = $state<IdeaStatus>(start.status ?? "open");
  let visible = $state(!(start.hidden ?? false));
  let touched = $state(false);
  let saving = $state(false);

  const options: GroupOption<IdeaStatus>[] = (Object.keys(ideaStatusLabels) as IdeaStatus[]).map((s) => ({ value: s, label: ideaStatusLabels[s].label }));
  const titleError = $derived(touched && ([...title.trim()].length < 3 || [...title.trim()].length > 140) ? "От 3 до 140 символов" : "");

  async function save(e: SubmitEvent) {
    e.preventDefault();
    touched = true;
    if (titleError || saving) return;
    saving = true;
    const fields = { title: title.trim(), body: body.trim(), status, hidden: !visible };
    try {
      const saved = idea
        ? await moderation.updateIdea(idea.id, fields)
        : await moderation.createIdea({ ...fields, submissionId: draft?.submissionId });
      snackbars.show(idea ? "Идея сохранена" : visible ? "Идея опубликована" : "Идея сохранена скрытой");
      onsaved(saved);
    } catch (err) {
      snackbars.error(err instanceof ApiError && err.field ? "Проверьте поля" : "Не удалось сохранить идею");
    } finally {
      saving = false;
    }
  }
</script>

<Dialog title={idea ? "Идея" : "Новая идея"} text="Так её увидят пользователи. Уберите из текста всё личное" icon="lightbulb" wide {onclose}>
  <form id="idea-editor" class="form" novalidate onsubmit={save}>
    <TextField label="Заголовок" bind:value={title} maxlength={140} placeholder="Виджет с очередью на физкультуру" error={titleError} onblur={() => (touched = true)} />
    <TextField label="Описание" bind:value={body} multiline optional maxlength={2000} placeholder="Что именно будет и зачем" />
    <div class="group">
      <span class="m3-label-large">Статус</span>
      <ButtonGroup {options} bind:value={status} small label="Статус" />
    </div>
    <label class="switch"><Switch bind:checked={visible} label="Показывать на сайте" />Показывать на сайте</label>
  </form>
  {#snippet actions()}
    <button class="m3-btn text" onclick={onclose}>Отмена</button>
    <button class="m3-btn" type="submit" form="idea-editor" disabled={saving}>{idea ? "Сохранить" : visible ? "Опубликовать" : "Сохранить"}</button>
  {/snippet}
</Dialog>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .group :global(.m3-group) {
    flex-wrap: wrap;
  }
  .switch {
    display: inline-flex;
    align-items: center;
    gap: 12px;
    font: var(--md-body-large);
  }
</style>
