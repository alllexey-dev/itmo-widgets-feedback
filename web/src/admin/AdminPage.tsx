import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Item } from '@astryxdesign/core/Item';
import { List } from '@astryxdesign/core/List';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Switch } from '@astryxdesign/core/Switch';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { Text } from '@astryxdesign/core/Text';
import { ToggleButton } from '@astryxdesign/core/ToggleButton';
import { Token } from '@astryxdesign/core/Token';
import { siteUrl, useNav } from '@itmo-widgets/frame';
import { Check, ExternalLink, Image, Inbox, Lightbulb, Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { BASE } from '../base';
import { moderation, type IdeaDraft, type SubmissionFilter } from '../lib/admin';
import { ApiError, type Idea, type Kind, type Submission, type SubmissionStatus } from '../lib/api';
import { plural, when } from '../lib/format';
import { kindLabels, kinds, submissionStatusLabels } from '../lib/labels';
import { useNotify } from '../lib/notify';
import { score } from '../lib/votes';
import { IconTile } from '../shared/IconTile';
import { LoadError } from '../shared/LoadError';
import { StatusToken } from '../shared/StatusToken';
import { SitePage } from '../site/SitePage';
import { IdeaEditor } from './IdeaEditor';
import { SubmissionDialog } from './SubmissionDialog';

import '../shared/shared.css';
import './admin.css';

type TabName = 'submissions' | 'ideas';

const statusFilters: { value: SubmissionStatus | ''; label: string }[] = [
  { value: 'new', label: 'Новые' },
  { value: 'in_progress', label: 'В работе' },
  { value: 'done', label: 'Готово' },
  { value: 'rejected', label: 'Отклонено' },
  { value: '', label: 'Все' },
];

const ALL_KINDS = 'all';

function Loading({ label }: { label?: string }) {
  return (
    <Center minHeight={240}>
      <Spinner size="lg" label={label} />
    </Center>
  );
}

/** `/admin`: submissions and published ideas, for people with the role of a moderator in this service. */
export default function AdminPage() {
  const notify = useNotify();
  const isSignedIn = !!useNav()?.user;
  const isNarrow = useMediaQuery('(max-width: 640px)');
  const [tab, setTab] = useState<TabName>('submissions');
  const [access, setAccess] = useState<'checking' | 'ok' | 'denied' | 'error'>('checking');

  const [filter, setFilterState] = useState<SubmissionFilter>({ status: 'new', kind: '' });
  const [submissions, setSubmissions] = useState<Submission[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<SubmissionStatus, number>>>({});
  const [isSubmissionsLoading, setSubmissionsLoading] = useState(false);
  const [isSubmissionsFailed, setSubmissionsFailed] = useState(false);
  const [openSubmission, setOpenSubmission] = useState<Submission | null>(null);

  const [ideaList, setIdeaList] = useState<Idea[] | null>(null);
  const [isIdeasFailed, setIdeasFailed] = useState(false);
  const [editing, setEditing] = useState<{ idea?: Idea; draft?: Partial<IdeaDraft> } | null>(null);
  const [deletingIdea, setDeletingIdea] = useState<Idea | null>(null);

  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);

  // The latest filter, so a slow answer for an older filter does not replace a newer one.
  const latest = useRef(filter);
  const loadSubmissions = useCallback(async (f: SubmissionFilter = latest.current) => {
    latest.current = f;
    setSubmissionsLoading(true);
    setSubmissionsFailed(false);
    try {
      const res = await moderation.submissions(f);
      if (latest.current !== f) return;
      setSubmissions(res.submissions);
      setCounts(res.counts);
    } catch {
      if (latest.current === f) setSubmissionsFailed(true);
    } finally {
      if (latest.current === f) setSubmissionsLoading(false);
    }
  }, []);

  const loadIdeas = useCallback(async () => {
    setIdeasFailed(false);
    try {
      setIdeaList((await moderation.ideas()).ideas);
    } catch {
      setIdeasFailed(true);
    }
  }, []);

  useEffect(() => {
    let isCurrent = true;
    moderation.me().then(
      () => {
        if (!isCurrent) return;
        setAccess('ok');
        void loadSubmissions();
        void loadIdeas();
      },
      (e: unknown) => {
        if (isCurrent) setAccess(e instanceof ApiError && e.status === 403 ? 'denied' : 'error');
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [loadSubmissions, loadIdeas]);

  function setFilter(next: Partial<SubmissionFilter>) {
    const f = { ...filter, ...next };
    setFilterState(f);
    void loadSubmissions(f);
  }

  function changed(s: Submission) {
    setOpenSubmission(s);
    void loadSubmissions();
  }

  function deleted() {
    setOpenSubmission(null);
    void loadSubmissions();
  }

  function publish(s: Submission) {
    setOpenSubmission(null);
    setEditing({ draft: { title: s.title, body: s.body, status: 'open', hidden: false, submissionId: s.id } });
  }

  function saved() {
    setEditing(null);
    void loadIdeas();
    void loadSubmissions();
  }

  async function toggleHidden(it: Idea, isVisible: boolean) {
    try {
      const updated = await moderation.updateIdea(it.id, { hidden: !isVisible });
      setIdeaList((list) => (list ?? []).map((i) => (i.id === it.id ? updated : i)));
      notify.show(isVisible ? 'Идея снова на сайте' : 'Идея скрыта с сайта');
    } catch {
      notify.error('Не удалось изменить видимость');
      void loadIdeas();
    }
  }

  async function removeIdea(it: Idea) {
    setDeletingIdea(null);
    try {
      await moderation.deleteIdea(it.id);
      notify.show('Идея удалена');
      void loadIdeas();
      void loadSubmissions();
    } catch {
      notify.error('Не удалось удалить идею');
    }
  }

  let content;
  if (access === 'checking') {
    content = <Loading label="Проверяем доступ" />;
  } else if (access === 'denied') {
    content = (
      <EmptyState
        icon={<Lock size={32} />}
        title="Нет доступа"
        description={isSignedIn ? 'Эта страница только для модераторов' : 'Войдите аккаунтом модератора'}
        actions={
          isSignedIn ? <Button label="К идеям" href={BASE} /> : <Button label="Войти" variant="primary" href={siteUrl('/app/login')} />
        }
      />
    );
  } else if (access === 'error') {
    content = (
      <LoadError
        title="Не удалось связаться с сервером"
        description="Попробуйте обновить страницу"
        retryLabel="Обновить"
        onRetry={() => location.reload()}
      />
    );
  } else {
    content = (
      <VStack gap={5}>
        <TabList value={tab} onChange={(value) => setTab(value as TabName)} hasDivider role="tablist">
          <Tab
            value="submissions"
            label="Обращения"
            panelId="admin-submissions"
            endContent={counts.new ? <Badge variant="info" label={String(counts.new)} /> : undefined}
          />
          <Tab
            value="ideas"
            label="Идеи"
            panelId="admin-ideas"
            endContent={ideaList ? <Badge label={String(ideaList.length)} /> : undefined}
          />
        </TabList>

        {tab === 'submissions' ? (
          <VStack gap={4} id="admin-submissions" role="tabpanel">
            <HStack gap={3} wrap="wrap" hAlign="between" vAlign="center">
              <HStack gap={2} wrap="wrap" role="group" aria-label="Статус">
                {statusFilters.map((f) => {
                  const isSelected = filter.status === f.value;
                  const count = f.value ? (counts[f.value] ?? 0) : total;
                  return (
                    <ToggleButton
                      key={f.label}
                      size="sm"
                      label={`${f.label}: ${count}`}
                      isPressed={isSelected}
                      icon={isSelected ? <Check size={14} /> : undefined}
                      onPressedChange={() => setFilter({ status: f.value })}
                      className="adm-chip"
                    >
                      {f.label} <span className="adm-chip-count">{count}</span>
                    </ToggleButton>
                  );
                })}
              </HStack>
              <SegmentedControl
                label="Тип"
                size="sm"
                value={filter.kind || ALL_KINDS}
                onChange={(value) => setFilter({ kind: value === ALL_KINDS ? '' : (value as Kind) })}
              >
                <SegmentedControlItem value={ALL_KINDS} label="Все типы" />
                {kinds.map((k) => {
                  const Icon = kindLabels[k].icon;
                  // On a phone the four kinds fit only without their icons.
                  const icon = isNarrow ? undefined : <Icon size={14} />;
                  return <SegmentedControlItem key={k} value={k} label={kindLabels[k].label} icon={icon} />;
                })}
              </SegmentedControl>
            </HStack>

            {submissions === null && isSubmissionsFailed ? (
              <LoadError title="Не удалось загрузить обращения" onRetry={() => void loadSubmissions()} />
            ) : submissions === null ? (
              <Loading label="Загружаем обращения" />
            ) : (
              <div className="adm-loadable" aria-busy={isSubmissionsLoading} data-loading={isSubmissionsLoading}>
                {submissions.length === 0 ? (
                  <EmptyState
                    icon={<Inbox size={32} />}
                    title="Здесь пусто"
                    description={filter.status === 'new' ? 'Новых обращений нет' : 'Ничего не нашлось с такими фильтрами'}
                  />
                ) : (
                  <Card padding={2}>
                    <List hasDividers aria-label="Обращения">
                      {submissions.map((s) => (
                        <SubmissionRow key={s.id} submission={s} onOpen={() => setOpenSubmission(s)} />
                      ))}
                    </List>
                  </Card>
                )}
              </div>
            )}
          </VStack>
        ) : (
          <VStack gap={4} id="admin-ideas" role="tabpanel">
            <HStack gap={3} wrap="wrap" hAlign="between" vAlign="center">
              <Text color="secondary">Опубликованные идеи видны на сайте, за них голосуют. Скрытые видны только здесь.</Text>
              <Button label="Новая идея" variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({})} />
            </HStack>
            {ideaList === null && isIdeasFailed ? (
              <LoadError title="Не удалось загрузить идеи" onRetry={() => void loadIdeas()} />
            ) : ideaList === null ? (
              <Loading label="Загружаем идеи" />
            ) : ideaList.length === 0 ? (
              <EmptyState icon={<Lightbulb size={32} />} title="Идей пока нет" description="Опубликуйте идею из обращения или создайте свою" />
            ) : (
              <Card padding={2}>
                <List hasDividers aria-label="Идеи">
                  {ideaList.map((it) => (
                    <IdeaRow
                      key={it.id}
                      idea={it}
                      isNarrow={isNarrow}
                      onEdit={() => setEditing({ idea: it })}
                      onToggle={(isVisible) => void toggleHidden(it, isVisible)}
                      onDelete={() => setDeletingIdea(it)}
                    />
                  ))}
                </List>
              </Card>
            )}
          </VStack>
        )}
      </VStack>
    );
  }

  return (
    <SitePage
      actions={<Button label="Открыть форму" variant="ghost" size="sm" icon={<ExternalLink size={16} />} href={BASE} isIconOnly={isNarrow} />}
    >
      <VStack gap={6} className="adm-page">
        <Heading level={1}>Обращения и идеи</Heading>
        {content}
      </VStack>

      {openSubmission ? (
        <SubmissionDialog
          key={openSubmission.id}
          submission={openSubmission}
          onChanged={changed}
          onDeleted={deleted}
          onPublish={publish}
          onClose={() => setOpenSubmission(null)}
        />
      ) : null}
      {editing ? <IdeaEditor idea={editing.idea} draft={editing.draft} onSaved={saved} onClose={() => setEditing(null)} /> : null}
      <AlertDialog
        isOpen={deletingIdea !== null}
        onOpenChange={(open) => !open && setDeletingIdea(null)}
        title="Удалить идею?"
        description={
          deletingIdea
            ? `«${deletingIdea.title}» исчезнет с сайта вместе с голосами (${deletingIdea.ups + (deletingIdea.downs ?? 0)}). Чтобы просто убрать её с сайта, выключите показ.`
            : ''
        }
        actionLabel="Удалить"
        cancelLabel="Отмена"
        onAction={() => deletingIdea && void removeIdea(deletingIdea)}
      />
    </SitePage>
  );
}

function SubmissionRow({ submission: s, onOpen }: { submission: Submission; onOpen: () => void }) {
  const status = submissionStatusLabels[s.status];
  const files = s.attachments.length;
  return (
    <Item
      as="li"
      align="start"
      onClick={onOpen}
      startContent={<IconTile icon={kindLabels[s.kind].icon} />}
      label={s.title}
      labelLines={2}
      description={s.body}
      descriptionLines={1}
      endContent={
        <VStack gap={1} hAlign="end">
          <Token label={status.label} color={status.tone} size="sm" />
          {files ? (
            <HStack gap={1} vAlign="center">
              <Image size={14} />
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {files} {plural(files, ['файл', 'файла', 'файлов'])}
              </Text>
            </HStack>
          ) : null}
          <Text type="supporting" color="secondary" hasTabularNumbers textWrap="nowrap">
            №{s.id} · {when(s.createdAt)}
          </Text>
        </VStack>
      }
    />
  );
}

function IdeaRow({
  idea: it,
  isNarrow,
  onEdit,
  onToggle,
  onDelete,
}: {
  idea: Idea;
  isNarrow: boolean;
  onEdit: () => void;
  onToggle: (isVisible: boolean) => void;
  onDelete: () => void;
}) {
  const downs = it.downs ?? 0;
  const tally = `${it.ups} за · ${downs} против · счёт ${score(it)}${it.submissionId ? ` · из обращения №${it.submissionId}` : ''}${it.hidden ? ' · скрыта' : ''}`;
  const controls = (
    <HStack gap={2} vAlign="center" wrap="wrap" hAlign={isNarrow ? 'start' : 'end'}>
      {downs > it.ups ? <Badge variant="warning" label="Больше против" /> : null}
      <StatusToken status={it.status} />
      <Switch label="Показывать на сайте" isLabelHidden value={!it.hidden} onChange={onToggle} />
      <IconButton label={`Изменить «${it.title}»`} tooltip="Изменить" variant="ghost" size="sm" icon={<Pencil size={16} />} onClick={onEdit} />
      <IconButton label={`Удалить «${it.title}»`} tooltip="Удалить" variant="ghost" size="sm" icon={<Trash2 size={16} />} onClick={onDelete} />
    </HStack>
  );
  return (
    <Item
      as="li"
      onClick={onEdit}
      label={
        // A hidden idea reads quieter than a published one.
        <Text color={it.hidden ? 'secondary' : 'primary'} maxLines={2} hasTruncateTooltip={false}>
          {it.title}
        </Text>
      }
      // A phone has no room beside the title: the controls go under it.
      description={
        isNarrow ? (
          <VStack gap={2} paddingBlockStart={1}>
            <Text type="supporting" color="secondary">
              {tally}
            </Text>
            {/* The switch's track is not a control Astryx recognises, so a press on it would also open
                the editor: the controls keep their clicks to themselves. */}
            <HStack onClick={(event) => event.stopPropagation()}>{controls}</HStack>
          </VStack>
        ) : (
          tally
        )
      }
      endContent={isNarrow ? undefined : controls}
    />
  );
}
