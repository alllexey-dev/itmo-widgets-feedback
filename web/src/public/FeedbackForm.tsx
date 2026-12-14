import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Grid } from '@astryxdesign/core/Grid';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Check, Lightbulb, Plus, Send } from 'lucide-react';
import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';

import { ApiError, upload, type Kind, type Meta, type Platform } from '../lib/api';
import type { LaunchContext } from '../lib/context';
import { addFiles, fileSize, isVideo, type FileRules } from '../lib/files';
import { kindLabels, kinds, platformLabels, platforms } from '../lib/labels';
import { useNotify } from '../lib/notify';
import { FileField } from './FileField';

const copy: Record<Kind, { title: string; titleHint: string; body: string; bodyHint: string }> = {
  bug: {
    title: 'Что не так',
    titleHint: 'Например: виджет расписания не обновляется',
    body: 'Подробности',
    bodyHint: 'Что вы делали, что ожидали увидеть и что произошло вместо этого',
  },
  idea: {
    title: 'Идея',
    titleHint: 'Например: виджет с очередью на физкультуру',
    body: 'Зачем это нужно',
    bodyHint: 'Как бы вы этим пользовались и чего сейчас не хватает',
  },
  other: {
    title: 'Тема',
    titleHint: 'Коротко, о чём сообщение',
    body: 'Сообщение',
    bodyHint: 'Расскажите всё, что считаете нужным',
  },
};

const ACCEPT = 'image/*,video/*,.heic,.heif,.mov';

type FieldName = 'title' | 'body' | 'appVersion' | 'device' | 'contact';
const FIELDS: FieldName[] = ['title', 'body', 'appVersion', 'device', 'contact'];

const length = (s: string) => [...s.trim()].length;

/** What is wrong with each field, before the server sees it; the server checks the same limits. */
function validate(v: Record<FieldName, string>): Record<FieldName, string> {
  return {
    title: length(v.title) < 3 ? 'Напишите хотя бы пару слов' : length(v.title) > 140 ? 'Не длиннее 140 символов' : '',
    body: length(v.body) < 10 ? 'Опишите чуть подробнее' : length(v.body) > 5000 ? 'Не длиннее 5000 символов' : '',
    appVersion: length(v.appVersion) > 40 ? 'Слишком длинно' : '',
    device: length(v.device) > 120 ? 'Слишком длинно' : '',
    contact: length(v.contact) > 200 ? 'Слишком длинно' : '',
  };
}

/** The server's verdict on a failed submission: a field to point at or a toast. */
function failure(err: unknown): { field?: string; message: string; isToast?: boolean } {
  if (!(err instanceof ApiError)) return { message: 'Не удалось отправить', isToast: true };
  switch (err.code) {
    case 'invalid':
      return err.field
        ? { field: err.field, message: 'Проверьте это поле' }
        : { message: 'Не удалось отправить: проверьте поля', isToast: true };
    case 'file_too_large':
    case 'too_large':
      return { field: 'files', message: 'Файлы слишком большие — уберите что-нибудь или сократите видео' };
    case 'unsupported_file':
      return { field: 'files', message: 'Какой-то файл не похож на скриншот или видео' };
    case 'rate_limited':
      return { message: 'Слишком много отправок — попробуйте через несколько минут', isToast: true };
    case 'network':
      return { message: 'Нет связи с сервером — проверьте интернет и попробуйте ещё раз', isToast: true };
    default:
      return { message: 'Не удалось отправить', isToast: true };
  }
}

/** The feedback form: kind, text, platform, version and device for a bug, files and a contact. */
export function FeedbackForm({ meta, launch, onShowIdeas }: { meta: Meta; launch: LaunchContext; onShowIdeas: () => void }) {
  const notify = useNotify();
  const isNarrow = useMediaQuery('(max-width: 420px)');
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<Kind>(launch.kind);
  const [values, setValues] = useState<Record<FieldName, string>>({
    title: '',
    body: '',
    appVersion: launch.version,
    device: launch.device,
    contact: '',
  });
  const [platform, setPlatform] = useState<Platform>(launch.platform);
  const [website, setWebsite] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [fileProblem, setFileProblem] = useState('');
  const startedAt = useRef(Date.now());

  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [isSending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sent, setSent] = useState<{ id: number; kind: Kind } | null>(null);

  // The form is much taller than the thank-you state: bring the result into view.
  const done = useRef<HTMLElement>(null);
  useEffect(() => {
    if (sent) done.current?.scrollIntoView({ block: 'center' });
  }, [sent]);

  const errors = validate(values);
  const c = copy[kind];
  const rules: FileRules = { accept: ACCEPT, maxFiles: meta.maxFiles, maxSize: (f) => (isVideo(f) ? meta.maxVideoBytes : meta.maxImageBytes) };

  const errorOf = (name: FieldName) => serverErrors[name] || (touched[name] ? errors[name] : '');
  const statusOf = (name: FieldName) => {
    const message = errorOf(name);
    return message ? { type: 'error' as const, message } : undefined;
  };
  const field = (name: FieldName) => ({
    htmlName: name,
    value: values[name],
    status: statusOf(name),
    onChange: (value: string) => {
      setValues((v) => ({ ...v, [name]: value }));
      if (serverErrors[name]) setServerErrors((e) => ({ ...e, [name]: '' }));
    },
    onBlur: () => setTouched((t) => ({ ...t, [name]: true })),
  });

  function add(added: File[]) {
    const next = addFiles(files, added, rules);
    setFiles(next.files);
    setFileProblem(next.problem);
    setServerErrors((e) => ({ ...e, files: '' }));
  }

  function remove(file: File) {
    setFiles((list) => list.filter((f) => f !== file));
    setFileProblem('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSending) return;
    setTouched({ title: true, body: true, appVersion: true, device: true, contact: true });
    const firstInvalid = FIELDS.find((name) => errors[name] && (kind === 'bug' || (name !== 'appVersion' && name !== 'device')));
    if (firstInvalid) {
      form.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    const data = new FormData();
    data.set('kind', kind);
    data.set('title', values.title.trim());
    data.set('body', values.body.trim());
    data.set('platform', platform);
    data.set('appVersion', kind === 'bug' ? values.appVersion.trim() : '');
    data.set('device', kind === 'bug' ? values.device.trim() : '');
    data.set('contact', values.contact.trim());
    data.set('website', website);
    data.set('elapsed', String(Date.now() - startedAt.current));
    for (const f of files) data.append('files', f, f.name);

    setSending(true);
    setProgress(0);
    setServerErrors({});
    try {
      const { id } = await upload<{ id: number }>('/api/feedback', data, setProgress);
      setSent({ id, kind });
    } catch (err) {
      const verdict = failure(err);
      if (verdict.isToast) notify.error(verdict.message);
      else if (verdict.field) setServerErrors({ [verdict.field]: verdict.message });
    } finally {
      setSending(false);
    }
  }

  function again() {
    setValues((v) => ({ ...v, title: '', body: '' }));
    setFiles([]);
    setFileProblem('');
    setTouched({});
    setServerErrors({});
    setSent(null);
    startedAt.current = Date.now();
  }

  function paste(event: ClipboardEvent) {
    const pasted = [...(event.clipboardData?.files ?? [])];
    if (pasted.length === 0) return;
    event.preventDefault();
    add(pasted);
  }

  if (sent) {
    return (
      <VStack ref={done} gap={3} hAlign="center" paddingBlock={6} className="fb-done" aria-live="polite">
        <span className="fb-done-icon">
          <Check size={36} />
        </span>
        <Heading level={2} justify="center">
          Спасибо!
        </Heading>
        <Text as="p" display="block" size="lg" color="secondary" justify="center" textWrap="pretty" className="fb-done-text">
          {sent.id > 0 ? `Обращение №${sent.id} у разработчика.` : 'Обращение у разработчика.'}
          {sent.kind === 'idea'
            ? ' Если идею поддержат, она появится среди тех, за которые можно голосовать.'
            : values.contact.trim()
              ? ' Если понадобятся подробности, вам напишут.'
              : ''}
        </Text>
        <HStack gap={2} wrap="wrap" hAlign="center" paddingBlockStart={2}>
          <Button label="Написать ещё" variant="primary" icon={<Plus size={16} />} onClick={again} />
          <Button label="Посмотреть идеи" icon={<Lightbulb size={16} />} onClick={onShowIdeas} />
        </HStack>
      </VStack>
    );
  }

  const percent = Math.round(progress * 100);
  return (
    <form ref={form} noValidate onSubmit={submit} onPaste={paste} className="fb-form">
      <VStack gap={5}>
        <SegmentedControl label="Тип обращения" layout="fill" size={isNarrow ? 'sm' : 'md'} value={kind} onChange={(value) => setKind(value as Kind)}>
          {kinds.map((k) => {
            const Icon = kindLabels[k].icon;
            // On a phone the three kinds fit only small and without their icons.
            const icon = isNarrow ? undefined : <Icon size={16} />;
            return <SegmentedControlItem key={k} value={k} label={kindLabels[k].label} icon={icon} />;
          })}
        </SegmentedControl>

        <TextInput label={c.title} placeholder={c.titleHint} autoComplete="off" {...field('title')} />
        <TextArea label={c.body} placeholder={c.bodyHint} rows={5} maxLength={5000} htmlMaxLength={5200} {...field('body')} />

        <VStack gap={2}>
          <Text type="label" weight="semibold">
            Платформа{' '}
            <Text type="inherit" color="secondary" weight="normal">
              · необязательно
            </Text>
          </Text>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <SegmentedControl label="Платформа" size="sm" value={platform} onChange={(value) => setPlatform(value as Platform)}>
              {platforms.map((p) => (
                <SegmentedControlItem key={p} value={p} label={platformLabels[p]} />
              ))}
            </SegmentedControl>
            {platform ? <Button label="Не важно" variant="ghost" size="sm" onClick={() => setPlatform('')} /> : null}
          </HStack>
        </VStack>

        {kind === 'bug' ? (
          <Grid columns={{ minWidth: 200 }} gap={4} align="start">
            <TextInput label="Версия" isOptional placeholder="2.3.0" {...field('appVersion')} />
            <TextInput label="Устройство" isOptional placeholder="Pixel 8, Android 15" {...field('device')} />
          </Grid>
        ) : null}

        <FileField
          files={files}
          accept={ACCEPT}
          description={`До ${meta.maxFiles} файлов: картинки до ${fileSize(meta.maxImageBytes)}, видео до ${fileSize(meta.maxVideoBytes)}. Можно перетащить или вставить`}
          error={serverErrors.files || fileProblem}
          isDisabled={isSending}
          onAdd={add}
          onRemove={remove}
        />

        <TextInput
          label="Telegram для ответа"
          isOptional
          placeholder="@username"
          autoComplete="off"
          description="Оставьте, если хотите, чтобы вам ответили"
          {...field('contact')}
        />

        {/* Left empty by people; bots fill every field. */}
        <span className="fb-trap" aria-hidden="true">
          <label>
            Сайт <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </label>
        </span>

        <Text as="p" display="block" type="supporting" color="secondary">
          Обращение и файлы видит только разработчик. Не прикладывайте скриншоты с паролями и личными данными.
        </Text>

        {isSending && files.length > 0 ? (
          <ProgressBar label={`Загружаем файлы — ${percent} %`} value={percent} hasValueLabel />
        ) : null}

        <HStack hAlign="end">
          <Button
            className="fb-submit"
            type="submit"
            size="lg"
            variant="primary"
            icon={<Send size={16} />}
            label={isSending ? 'Отправляем…' : 'Отправить'}
            isLoading={isSending}
          />
        </HStack>
      </VStack>
    </form>
  );
}
