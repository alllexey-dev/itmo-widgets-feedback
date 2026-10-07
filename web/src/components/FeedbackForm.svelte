<script lang="ts">
  import { ButtonGroup, FileDrop, fileSize, Icon, isVideo, Shape, snackbars, TextField, WavyProgress, type GroupOption } from "@alllexey/ui";
  import { ApiError, upload, type Kind, type Meta, type Platform } from "../lib/api";
  import type { LaunchContext } from "../lib/context";
  import { kindLabels, platformLabels } from "../lib/labels";

  let { meta, launch, onshowideas }: { meta: Meta; launch: LaunchContext; onshowideas: () => void } = $props();

  const copy: Record<Kind, { title: string; titleHint: string; body: string; bodyHint: string }> = {
    bug: {
      title: "Что не так",
      titleHint: "Например: виджет расписания не обновляется",
      body: "Подробности",
      bodyHint: "Что вы делали, что ожидали увидеть и что произошло вместо этого",
    },
    idea: {
      title: "Идея",
      titleHint: "Например: виджет с очередью на физкультуру",
      body: "Зачем это нужно",
      bodyHint: "Как бы вы этим пользовались и чего сейчас не хватает",
    },
    other: {
      title: "Тема",
      titleHint: "Коротко, о чём сообщение",
      body: "Сообщение",
      bodyHint: "Расскажите всё, что считаете нужным",
    },
  };
  const kindOptions: GroupOption<Kind>[] = (Object.keys(kindLabels) as Kind[]).map((k) => ({ value: k, label: kindLabels[k].label, icon: kindLabels[k].icon }));
  const platformOptions: GroupOption<Platform>[] = (Object.keys(platformLabels) as Exclude<Platform, "">[]).map((p) => ({ value: p, label: platformLabels[p] }));

  // svelte-ignore state_referenced_locally
  const initial = launch;
  let kind = $state<Kind>(initial.kind);
  let title = $state("");
  let body = $state("");
  let platform = $state<Platform>(initial.platform);
  let appVersion = $state(initial.version);
  let device = $state(initial.device);
  let contact = $state("");
  let website = $state("");
  let files = $state<File[]>([]);
  let startedAt = Date.now();

  let touched = $state<Record<string, boolean>>({});
  let serverErrors = $state<Record<string, string>>({});
  let sending = $state(false);
  let progress = $state(0);
  let sent = $state<{ id: number; kind: Kind } | null>(null);
  let picker: FileDrop | undefined = $state();
  let fields: Partial<Record<string, TextField>> = $state({});

  const length = (s: string) => [...s.trim()].length;
  const errors = $derived({
    title: length(title) < 3 ? "Напишите хотя бы пару слов" : length(title) > 140 ? "Не длиннее 140 символов" : "",
    body: length(body) < 10 ? "Опишите чуть подробнее" : length(body) > 5000 ? "Не длиннее 5000 символов" : "",
    appVersion: length(appVersion) > 40 ? "Слишком длинно" : "",
    device: length(device) > 120 ? "Слишком длинно" : "",
    contact: length(contact) > 200 ? "Слишком длинно" : "",
  });
  type FieldName = keyof typeof errors;
  const errorOf = (name: FieldName) => serverErrors[name] || (touched[name] ? errors[name] : "");
  const c = $derived(copy[kind]);

  function blur(name: FieldName) {
    touched[name] = true;
  }

  function edited(name: string) {
    if (serverErrors[name]) serverErrors = { ...serverErrors, [name]: "" };
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (sending) return;
    touched = { title: true, body: true, appVersion: true, device: true, contact: true };
    const firstInvalid = (Object.keys(errors) as FieldName[]).find((k) => errors[k]);
    if (firstInvalid) {
      fields[firstInvalid]?.focus();
      return;
    }
    const form = new FormData();
    form.set("kind", kind);
    form.set("title", title.trim());
    form.set("body", body.trim());
    form.set("platform", platform);
    form.set("appVersion", kind === "bug" ? appVersion.trim() : "");
    form.set("device", kind === "bug" ? device.trim() : "");
    form.set("contact", contact.trim());
    form.set("website", website);
    form.set("elapsed", String(Date.now() - startedAt));
    for (const f of files) form.append("files", f, f.name);

    sending = true;
    progress = 0;
    serverErrors = {};
    try {
      const { id } = await upload<{ id: number }>("/api/feedback", form, (p) => (progress = p));
      sent = { id, kind };
    } catch (err) {
      fail(err);
    } finally {
      sending = false;
    }
  }

  function fail(err: unknown) {
    if (!(err instanceof ApiError)) {
      snackbars.error("Не удалось отправить");
      return;
    }
    switch (err.code) {
      case "invalid":
        if (err.field) serverErrors = { [err.field]: "Проверьте это поле" };
        else snackbars.error("Не удалось отправить: проверьте поля");
        return;
      case "file_too_large":
      case "too_large":
        serverErrors = { files: "Файлы слишком большие — уберите что-нибудь или сократите видео" };
        return;
      case "unsupported_file":
        serverErrors = { files: "Какой-то файл не похож на скриншот или видео" };
        return;
      case "rate_limited":
        snackbars.error("Слишком много отправок — попробуйте через несколько минут");
        return;
      case "network":
        snackbars.error("Нет связи с сервером — проверьте интернет и попробуйте ещё раз");
        return;
      default:
        snackbars.error("Не удалось отправить");
    }
  }

  function again() {
    title = "";
    body = "";
    files = [];
    touched = {};
    serverErrors = {};
    sent = null;
    startedAt = Date.now();
  }

  function paste(e: ClipboardEvent) {
    const pasted = [...(e.clipboardData?.files ?? [])];
    if (pasted.length === 0) return;
    e.preventDefault();
    picker?.add(pasted);
  }
</script>

{#if sent}
  <div class="done" aria-live="polite">
    <Shape shape="sunny" size={88} color="var(--md-primary-container)" fg="var(--md-on-primary-container)">
      <Icon name="check" size={40} />
    </Shape>
    <h2 class="m3-headline-small">Спасибо!</h2>
    <p class="m3-body-large m3-muted">
      {#if sent.id > 0}Обращение №{sent.id} у разработчика.{:else}Обращение у разработчика.{/if}
      {#if sent.kind === "idea"}
        Если идею поддержат, она появится среди тех, за которые можно голосовать.
      {:else if contact.trim()}
        Если понадобятся подробности, вам напишут.
      {/if}
    </p>
    <div class="row">
      <button class="m3-btn" onclick={again}><Icon name="add" />Написать ещё</button>
      <button class="m3-btn tonal" onclick={onshowideas}><Icon name="lightbulb" />Посмотреть идеи</button>
    </div>
  </div>
{:else}
  <form novalidate onsubmit={submit} onpaste={paste}>
    <div class="kinds">
      <ButtonGroup options={kindOptions} bind:value={kind} label="Тип обращения" />
    </div>

    <TextField bind:this={fields.title} label={c.title} bind:value={title} placeholder={c.titleHint} maxlength={160} autocomplete="off"
      error={errorOf("title")} onblur={() => blur("title")} oninput={() => edited("title")} />

    <TextField bind:this={fields.body} label={c.body} bind:value={body} placeholder={c.bodyHint} multiline maxlength={5200}
      error={errorOf("body")} onblur={() => blur("body")} oninput={() => edited("body")} />

    <div class="field-group">
      <span class="m3-label-large">Платформа<span class="m3-muted">{" · необязательно"}</span></span>
      <div class="platforms">
        <ButtonGroup options={platformOptions} bind:value={platform} small label="Платформа" />
        {#if platform}
          <button type="button" class="m3-btn text small" onclick={() => (platform = "")}>Не важно</button>
        {/if}
      </div>
    </div>

    {#if kind === "bug"}
      <div class="pair">
        <TextField bind:this={fields.appVersion} label="Версия" optional bind:value={appVersion} placeholder="2.3.0" maxlength={40}
          error={errorOf("appVersion")} onblur={() => blur("appVersion")} oninput={() => edited("appVersion")} />
        <TextField bind:this={fields.device} label="Устройство" optional bind:value={device} placeholder="Pixel 8, Android 15" maxlength={120}
          error={errorOf("device")} onblur={() => blur("device")} oninput={() => edited("device")} />
      </div>
    {/if}

    <FileDrop
      bind:this={picker}
      bind:files
      accept="image/*,video/*,.heic,.heif,.mov"
      maxFiles={meta.maxFiles}
      maxSize={(f) => (isVideo(f) ? meta.maxVideoBytes : meta.maxImageBytes)}
      icon="add_photo_alternate"
      title="Добавить скриншоты или видео"
      hint="До {meta.maxFiles} файлов: картинки до {fileSize(meta.maxImageBytes)}, видео до {fileSize(meta.maxVideoBytes)}. Можно перетащить или вставить"
      error={serverErrors.files ?? ""}
    />

    <TextField bind:this={fields.contact} label="Telegram для ответа" optional bind:value={contact} placeholder="@username" maxlength={200}
      autocomplete="off" hint="Оставьте, если хотите, чтобы вам ответили"
      error={errorOf("contact")} onblur={() => blur("contact")} oninput={() => edited("contact")} />

    <!-- Left empty by people; bots fill every field. -->
    <div class="trap" aria-hidden="true">
      <label>Сайт <input tabindex="-1" autocomplete="off" bind:value={website} /></label>
    </div>

    <p class="privacy m3-body-small m3-muted">
      Обращение и файлы видит только разработчик. Не прикладывайте скриншоты с паролями и личными данными.
    </p>

    {#if sending && files.length > 0}
      <div class="progress" aria-live="polite">
        <WavyProgress value={progress * 100} />
        <span class="m3-label-medium m3-muted m3-num">Загружаем файлы — {Math.round(progress * 100)} %</span>
      </div>
    {/if}

    <div class="submit">
      <button class="m3-btn large" type="submit" disabled={sending}>
        <Icon name="send" />{sending ? "Отправляем…" : "Отправить"}
      </button>
    </div>
  </form>
{/if}

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .kinds :global(.m3-group) {
    width: 100%;
  }
  .kinds :global(.m3-group > button) {
    flex: 1;
    min-width: 0;
    justify-content: center;
  }
  @media (max-width: 420px) {
    .kinds :global(.m3-group > button) {
      padding: 0 8px;
    }
  }
  .field-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .platforms {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: start;
    gap: 16px;
  }
  @media (max-width: 520px) {
    .pair {
      grid-template-columns: 1fr;
    }
  }
  .trap {
    position: absolute;
    left: -10000px;
    width: 1px;
    height: 1px;
    overflow: hidden;
  }
  .privacy {
    margin: -4px 0 0;
  }
  .progress {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .submit {
    display: flex;
    justify-content: flex-end;
  }
  @media (max-width: 520px) {
    .submit .m3-btn {
      width: 100%;
    }
  }
  .done {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 12px;
    padding: 24px 0 8px;
    animation: m3-pop 0.5s var(--md-spring-default);
  }
  .done h2,
  .done p {
    margin: 0;
  }
  .done p {
    max-width: 420px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 8px;
  }
</style>
