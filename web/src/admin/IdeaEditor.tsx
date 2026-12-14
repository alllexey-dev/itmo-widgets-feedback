import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useId, useState, type FormEvent } from 'react';

import { moderation, type IdeaDraft } from '../lib/admin';
import { ApiError, type Idea, type IdeaStatus } from '../lib/api';
import { ideaStatusLabels, ideaStatuses } from '../lib/labels';
import { useNotify } from '../lib/notify';

/**
 * Create or edit a public idea. The public text is the moderator's: rewrite the user's words so nothing
 * personal gets published.
 */
export function IdeaEditor({
  idea,
  draft,
  onSaved,
  onClose,
}: {
  idea?: Idea;
  draft?: Partial<IdeaDraft>;
  onSaved: (idea: Idea) => void;
  onClose: () => void;
}) {
  const notify = useNotify();
  const formId = useId();
  const [start] = useState<Partial<IdeaDraft>>(() => idea ?? draft ?? {});
  const [title, setTitle] = useState(start.title ?? '');
  const [body, setBody] = useState(start.body ?? '');
  const [status, setStatus] = useState<IdeaStatus>(start.status ?? 'open');
  const [isVisible, setVisible] = useState(!(start.hidden ?? false));
  const [isTouched, setTouched] = useState(false);
  const [isSaving, setSaving] = useState(false);

  const titleLength = [...title.trim()].length;
  const titleError = isTouched && (titleLength < 3 || titleLength > 140) ? 'От 3 до 140 символов' : '';

  async function save(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (titleLength < 3 || titleLength > 140 || isSaving) return;
    setSaving(true);
    const fields = { title: title.trim(), body: body.trim(), status, hidden: !isVisible };
    try {
      const saved = idea
        ? await moderation.updateIdea(idea.id, fields)
        : await moderation.createIdea({ ...fields, submissionId: draft?.submissionId });
      notify.show(idea ? 'Идея сохранена' : isVisible ? 'Идея опубликована' : 'Идея сохранена скрытой');
      onSaved(saved);
    } catch (err) {
      notify.error(err instanceof ApiError && err.field ? 'Проверьте поля' : 'Не удалось сохранить идею');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog isOpen purpose="form" width={600} onOpenChange={(open) => !open && onClose()}>
      <Layout
        header={
          <DialogHeader
            title={idea ? 'Идея' : 'Новая идея'}
            subtitle="Так её увидят пользователи. Уберите из текста всё личное"
            onOpenChange={onClose}
          />
        }
        content={
          <LayoutContent>
            <form id={formId} noValidate onSubmit={save}>
              <VStack gap={4}>
                <TextInput
                  label="Заголовок"
                  value={title}
                  onChange={setTitle}
                  placeholder="Виджет с очередью на физкультуру"
                  status={titleError ? { type: 'error', message: titleError } : undefined}
                  onBlur={() => setTouched(true)}
                />
                <TextArea
                  label="Описание"
                  value={body}
                  onChange={setBody}
                  isOptional
                  rows={4}
                  maxLength={2000}
                  placeholder="Что именно будет и зачем"
                />
                <VStack gap={2}>
                  <Text type="label" weight="semibold">
                    Статус
                  </Text>
                  <HStack wrap="wrap">
                    <SegmentedControl label="Статус" size="sm" value={status} onChange={(value) => setStatus(value as IdeaStatus)}>
                      {ideaStatuses.map((s) => (
                        <SegmentedControlItem key={s} value={s} label={ideaStatusLabels[s].label} />
                      ))}
                    </SegmentedControl>
                  </HStack>
                </VStack>
                <Switch label="Показывать на сайте" value={isVisible} onChange={setVisible} />
              </VStack>
            </form>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Отмена" variant="ghost" isDisabled={isSaving} onClick={onClose} />
              <Button
                type="submit"
                form={formId}
                variant="primary"
                label={idea ? 'Сохранить' : isVisible ? 'Опубликовать' : 'Сохранить'}
                isLoading={isSaving}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
