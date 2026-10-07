<script lang="ts">
  import { ButtonGroup, ConfirmDialog, Dialog, fileSize, Icon, snackbars, TextField, type GroupOption } from "@alllexey/ui";
  import type { Submission, SubmissionStatus } from "../../lib/api";
  import { attachmentUrl, moderation } from "../../lib/admin";
  import { when } from "../../lib/format";
  import { kindLabels, platformLabels, submissionStatusLabels } from "../../lib/labels";

  // One submission: what the user wrote, the files, the status and a private note. A status change applies
  // at once; publishing hands the text to the idea editor.
  let { submission, onchanged, ondeleted, onpublish, onclose }: {
    submission: Submission;
    onchanged: (s: Submission) => void;
    ondeleted: (id: number) => void;
    onpublish: (s: Submission) => void;
    onclose: () => void;
  } = $props();

  // svelte-ignore state_referenced_locally
  let status = $state<SubmissionStatus>(submission.status);
  // svelte-ignore state_referenced_locally
  let note = $state(submission.note);
  let confirmDelete = $state(false);

  const statusOptions: GroupOption<SubmissionStatus>[] = (Object.keys(submissionStatusLabels) as SubmissionStatus[]).map((s) => ({ value: s, label: submissionStatusLabels[s].label }));
  const details = $derived(
    [
      ["Тип", kindLabels[submission.kind].label],
      ["Платформа", submission.platform ? platformLabels[submission.platform] : ""],
      ["Версия", submission.appVersion],
      ["Устройство", submission.device],
      ["Telegram", submission.contact],
      ["Получено", `${when(submission.createdAt)}, ${new Date(submission.createdAt).toLocaleString("ru-RU")}`],
    ].filter(([, v]) => v),
  );
  // A Telegram username becomes a link; anything else stays as the user typed it.
  const telegram = $derived(/^@?([A-Za-z0-9_]{4,32})$/.exec(submission.contact.trim())?.[1] ?? "");
  const noteChanged = $derived(note.trim() !== submission.note);

  async function setStatus(next: SubmissionStatus) {
    try {
      onchanged(await moderation.updateSubmission(submission.id, { status: next }));
      snackbars.show(`Статус: ${submissionStatusLabels[next].label.toLowerCase()}`);
    } catch {
      status = submission.status;
      snackbars.error("Не удалось сменить статус");
    }
  }

  async function saveNote() {
    try {
      onchanged(await moderation.updateSubmission(submission.id, { note: note.trim() }));
      snackbars.show("Заметка сохранена");
    } catch {
      snackbars.error("Не удалось сохранить заметку");
    }
  }

  async function remove() {
    confirmDelete = false;
    try {
      await moderation.deleteSubmission(submission.id);
      snackbars.show(`Обращение №${submission.id} удалено`);
      ondeleted(submission.id);
    } catch {
      snackbars.error("Не удалось удалить обращение");
    }
  }
</script>

<Dialog title={submission.title} icon={kindLabels[submission.kind].icon} wide {onclose}>
  <dl class="details">
    {#each details as [label, value]}
      <dt class="m3-label-medium m3-muted">{label}</dt>
      <dd class="m3-body-medium">
        {#if label === "Telegram" && telegram}<a href="https://t.me/{telegram}" target="_blank" rel="noopener noreferrer">@{telegram}</a>{:else}{value}{/if}
      </dd>
    {/each}
  </dl>

  <p class="body m3-body-large">{submission.body}</p>

  {#if submission.attachments.length > 0}
    <ul class="files" aria-label="Вложения">
      {#each submission.attachments as a (a.id)}
        <li class="file">
          {#if a.mime.startsWith("image/") && a.mime !== "image/heic"}
            <a href={attachmentUrl(a.id)} target="_blank" rel="noopener"><img src={attachmentUrl(a.id)} alt={a.name} loading="lazy" /></a>
          {:else if a.mime.startsWith("video/")}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video src={attachmentUrl(a.id)} controls preload="metadata"></video>
          {:else}
            <div class="placeholder"><Icon name={a.mime.startsWith("video/") ? "videocam" : "image"} size={32} /><span class="m3-body-small">Браузер не покажет этот формат</span></div>
          {/if}
          <div class="caption">
            <span class="m3-label-medium m3-clip" title={a.name}>{a.name}</span>
            <span class="m3-label-small m3-muted">{fileSize(a.size)}</span>
            <a class="m3-icon-btn" href={attachmentUrl(a.id, true)} aria-label="Скачать {a.name}" title="Скачать"><Icon name="download" size={20} /></a>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="group">
    <span class="m3-label-large">Статус</span>
    <ButtonGroup options={statusOptions} bind:value={status} small label="Статус" onchange={setStatus} />
  </div>

  <div class="note">
    <TextField label="Заметка" bind:value={note} multiline rows={3} optional maxlength={5000} placeholder="Видна только модераторам" />
    {#if noteChanged}<button class="m3-btn tonal small" onclick={saveNote}>Сохранить заметку</button>{/if}
  </div>

  {#snippet actions()}
    <button class="m3-btn danger-tonal" onclick={() => (confirmDelete = true)}><Icon name="delete" />Удалить</button>
    <span class="spacer"></span>
    {#if submission.ideaId}
      <span class="m3-pill ok"><Icon name="check" size={16} />Опубликовано как идея</span>
    {:else}
      <button class="m3-btn tonal" onclick={() => onpublish(submission)}><Icon name="lightbulb" />Опубликовать как идею</button>
    {/if}
    <button class="m3-btn text" onclick={onclose}>Закрыть</button>
  {/snippet}
</Dialog>

{#if confirmDelete}
  <ConfirmDialog
    danger
    title="Удалить обращение №{submission.id}?"
    text="Текст и вложения удалятся без возможности восстановления."
    confirmLabel="Удалить"
    requireText={String(submission.id)}
    onconfirm={remove}
    oncancel={() => (confirmDelete = false)}
  />
{/if}

<style>
  .details {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 6px 16px;
    margin: 0;
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .body {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .files {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .file {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--md-shape-md);
    background: var(--md-surface-container);
  }
  .file img,
  .file video,
  .placeholder {
    display: block;
    width: 100%;
    height: 160px;
    object-fit: cover;
    background: var(--md-surface-container-highest);
  }
  .file video {
    object-fit: contain;
  }
  .placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--md-on-surface-variant);
  }
  .caption {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 4px 4px 12px;
    min-width: 0;
  }
  .caption > .m3-clip {
    flex: 1;
  }
  .group,
  .note {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .note {
    align-items: stretch;
  }
  .note > button {
    align-self: flex-end;
  }
  .spacer {
    flex: 1;
  }
</style>
