import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { Link } from '@astryxdesign/core/Link';
import { MetadataList, MetadataListItem } from '@astryxdesign/core/MetadataList';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Token } from '@astryxdesign/core/Token';
import { Check, Download, Image, Lightbulb, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { attachmentUrl, moderation } from '../lib/admin';
import type { Attachment, Submission, SubmissionStatus } from '../lib/api';
import { fileSize } from '../lib/files';
import { when } from '../lib/format';
import { kindLabels, platformLabels, submissionStatusLabels, submissionStatuses } from '../lib/labels';
import { useNotify } from '../lib/notify';

/** One attachment: a preview the browser can show (the server sends it with a sandbox CSP) and a download. */
function AttachmentTile({ file }: { file: Attachment }) {
  const url = attachmentUrl(file.id);
  const isVideo = file.mime.startsWith('video/');
  return (
    <li className="adm-file">
      {file.mime.startsWith('image/') && file.mime !== 'image/heic' ? (
        <a href={url} target="_blank" rel="noopener">
          <img className="adm-file-preview" src={url} alt={file.name} loading="lazy" />
        </a>
      ) : isVideo ? (
        <video className="adm-file-preview" src={url} controls preload="metadata" />
      ) : (
        <VStack gap={1.5} hAlign="center" vAlign="center" className="adm-file-preview adm-file-placeholder">
          <Image size={32} />
          <Text type="supporting">Браузер не покажет этот формат</Text>
        </VStack>
      )}
      <HStack gap={2} vAlign="center" paddingInlineStart={3} paddingInlineEnd={1} paddingBlock={1}>
        <VStack gap={0} className="adm-file-name">
          <Text weight="medium" maxLines={1}>
            {file.name}
          </Text>
          <Text type="supporting" color="secondary">
            {fileSize(file.size)}
          </Text>
        </VStack>
        <IconButton label={`Скачать ${file.name}`} tooltip="Скачать" variant="ghost" size="sm" icon={<Download size={16} />} href={attachmentUrl(file.id, true)} />
      </HStack>
    </li>
  );
}

/**
 * One submission: what the user wrote, the files, the status and a private note. A status change applies
 * at once; publishing hands the text to the idea editor. Deleting asks for the number of the submission
 * in the same dialog (dialogs are never nested).
 */
export function SubmissionDialog({
  submission,
  onChanged,
  onDeleted,
  onPublish,
  onClose,
}: {
  submission: Submission;
  onChanged: (s: Submission) => void;
  onDeleted: (id: number) => void;
  onPublish: (s: Submission) => void;
  onClose: () => void;
}) {
  const notify = useNotify();
  const [status, setStatus] = useState<SubmissionStatus>(submission.status);
  const [note, setNote] = useState(submission.note);
  const [isSavingNote, setSavingNote] = useState(false);
  const [isConfirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [isDeleting, setDeleting] = useState(false);

  const KindIcon = kindLabels[submission.kind].icon;
  // A Telegram username becomes a link; anything else stays as the user typed it.
  const telegram = /^@?([A-Za-z0-9_]{4,32})$/.exec(submission.contact.trim())?.[1] ?? '';
  const details = (
    [
      ['Тип', kindLabels[submission.kind].label],
      ['Платформа', submission.platform ? platformLabels[submission.platform] : ''],
      ['Версия', submission.appVersion],
      ['Устройство', submission.device],
      ['Telegram', submission.contact],
      ['Получено', `${when(submission.createdAt)}, ${new Date(submission.createdAt).toLocaleString('ru-RU')}`],
    ] as const
  ).filter(([, v]) => v);
  const isNoteChanged = note.trim() !== submission.note;

  async function changeStatus(next: SubmissionStatus) {
    setStatus(next);
    try {
      onChanged(await moderation.updateSubmission(submission.id, { status: next }));
      notify.show(`Статус: ${submissionStatusLabels[next].label.toLowerCase()}`);
    } catch {
      setStatus(submission.status);
      notify.error('Не удалось сменить статус');
    }
  }

  async function saveNote() {
    setSavingNote(true);
    try {
      onChanged(await moderation.updateSubmission(submission.id, { note: note.trim() }));
      notify.show('Заметка сохранена');
    } catch {
      notify.error('Не удалось сохранить заметку');
    } finally {
      setSavingNote(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await moderation.deleteSubmission(submission.id);
      notify.show(`Обращение №${submission.id} удалено`);
      onDeleted(submission.id);
    } catch {
      notify.error('Не удалось удалить обращение');
      setDeleting(false);
    }
  }

  if (isConfirming) {
    const back = () => {
      setConfirming(false);
      setTyped('');
    };
    return (
      <Dialog isOpen purpose="form" width={440} onOpenChange={(open) => !open && !isDeleting && back()}>
        <Layout
          header={<DialogHeader title={`Удалить обращение №${submission.id}?`} onOpenChange={isDeleting ? undefined : back} />}
          content={
            <LayoutContent>
              <form
                id="delete-submission"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (typed.trim() === String(submission.id)) void remove();
                }}
              >
                <VStack gap={4}>
                  <Text as="p" display="block">
                    Текст и вложения удалятся без возможности восстановления.
                  </Text>
                  <TextInput
                    label={`Чтобы подтвердить, введите ${submission.id}`}
                    value={typed}
                    onChange={setTyped}
                    autoComplete="off"
                    inputMode="numeric"
                    hasAutoFocus
                  />
                </VStack>
              </form>
            </LayoutContent>
          }
          footer={
            <LayoutFooter>
              <HStack gap={2} hAlign="end">
                <Button label="Отмена" variant="ghost" isDisabled={isDeleting} onClick={back} />
                <Button
                  type="submit"
                  form="delete-submission"
                  label="Удалить"
                  variant="destructive"
                  isDisabled={typed.trim() !== String(submission.id)}
                  isLoading={isDeleting}
                />
              </HStack>
            </LayoutFooter>
          }
        />
      </Dialog>
    );
  }

  return (
    <Dialog isOpen purpose="form" width={760} onOpenChange={(open) => !open && onClose()}>
      <Layout
        header={
          <DialogHeader
            title={submission.title}
            subtitle={`№${submission.id} · ${kindLabels[submission.kind].label}`}
            startContent={<KindIcon size={20} />}
            onOpenChange={onClose}
          />
        }
        content={
          <LayoutContent>
            <VStack gap={5}>
              <MetadataList label={{ position: 'start', width: 120 }}>
                {details.map(([label, value]) => (
                  <MetadataListItem key={label} label={label}>
                    {label === 'Telegram' && telegram ? (
                      <Link href={`https://t.me/${telegram}`} target="_blank" rel="noopener noreferrer">
                        @{telegram}
                      </Link>
                    ) : (
                      <Text wordBreak="break-word">{value}</Text>
                    )}
                  </MetadataListItem>
                ))}
              </MetadataList>

              <Text as="p" display="block" size="lg" className="adm-prewrap">
                {submission.body}
              </Text>

              {submission.attachments.length > 0 ? (
                <ul className="adm-files" aria-label="Вложения">
                  {submission.attachments.map((a) => (
                    <AttachmentTile key={a.id} file={a} />
                  ))}
                </ul>
              ) : null}

              <VStack gap={2}>
                <Text type="label" weight="semibold">
                  Статус
                </Text>
                <HStack wrap="wrap">
                  <SegmentedControl label="Статус" size="sm" value={status} onChange={(value) => void changeStatus(value as SubmissionStatus)}>
                    {submissionStatuses.map((s) => (
                      <SegmentedControlItem key={s} value={s} label={submissionStatusLabels[s].label} />
                    ))}
                  </SegmentedControl>
                </HStack>
              </VStack>

              <VStack gap={2}>
                <TextArea
                  label="Заметка"
                  value={note}
                  onChange={setNote}
                  rows={3}
                  isOptional
                  maxLength={5000}
                  placeholder="Видна только модераторам"
                />
                {isNoteChanged ? (
                  <HStack hAlign="end">
                    <Button label="Сохранить заметку" size="sm" isLoading={isSavingNote} onClick={() => void saveNote()} />
                  </HStack>
                ) : null}
              </VStack>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Button label="Удалить" variant="destructive" icon={<Trash2 size={16} />} onClick={() => setConfirming(true)} />
              <HStack gap={2} vAlign="center" wrap="wrap" hAlign="end" className="adm-footer-end">
                {submission.ideaId ? (
                  <Token label="Опубликовано как идея" color="green" icon={<Check size={14} />} />
                ) : (
                  <Button label="Опубликовать как идею" icon={<Lightbulb size={16} />} onClick={() => onPublish(submission)} />
                )}
                <Button label="Закрыть" variant="ghost" onClick={onClose} />
              </HStack>
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

