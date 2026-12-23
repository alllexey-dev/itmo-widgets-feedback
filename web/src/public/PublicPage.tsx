import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Center } from '@astryxdesign/core/Center';
import { Heading } from '@astryxdesign/core/Heading';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { useNav } from '@itmo-widgets/frame';
import { Inbox, Lightbulb } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';

import { here } from '../base';
import { isModerator } from '../lib/admin';
import { api, type Meta } from '../lib/api';
import { readLaunchContext } from '../lib/context';
import { useNotify } from '../lib/notify';
import { LoadError } from '../shared/LoadError';
import { SitePage } from '../site/SitePage';
import { FeedbackForm } from './FeedbackForm';
import { CLOUD_MIN_WIDTH, IdeaCloud } from './IdeaCloud';
import { IdeaStrip } from './IdeaStrip';
import { ideasStore, useIdeas } from './ideasStore';

// The dialogs load on first use: the form comes first.
const AllIdeasDialog = lazy(() => import('./AllIdeasDialog'));
const IdeaDialog = lazy(() => import('./IdeaDialog'));

import '../shared/shared.css';
import './public.css';

/** The feedback form, with published ideas floating beside it (wide screens) or under it. */
export function PublicPage() {
  const notify = useNotify();
  const { items } = useIdeas();
  const [launch] = useState(() => readLaunchContext(location.search));
  const [meta, setMeta] = useState<Meta | null>(null);
  const [isMetaFailed, setMetaFailed] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [isListOpen, setListOpen] = useState(false);
  const isPhone = useMediaQuery('(max-width: 640px)');
  const isWide = useMediaQuery(`(min-width: ${CLOUD_MIN_WIDTH}px)`);

  // Only a signed-in visitor can have a role; asking for everybody would wait for Backend for nothing.
  const isu = useNav()?.user?.isu;
  const [canModerate, setCanModerate] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    if (isu === undefined) setCanModerate(false);
    else
      isModerator().then(
        (yes) => isCurrent && setCanModerate(yes),
        () => undefined,
      );
    return () => {
      isCurrent = false;
    };
  }, [isu]);

  const opened = openId === null ? undefined : items.find((i) => i.id === openId);

  const loadMeta = useCallback(async () => {
    setMetaFailed(false);
    try {
      setMeta(await api<Meta>('/api/meta'));
    } catch {
      setMetaFailed(true);
    }
  }, []);

  useEffect(() => {
    ideasStore.onError = notify.error;
  }, [notify]);

  useEffect(() => {
    void loadMeta();
    void ideasStore.load().then(() => {
      // Fetch the dialogs' code once the page is up, so the first click opens them at once.
      void import('./AllIdeasDialog');
      void import('./IdeaDialog');
    });
  }, [loadMeta]);

  function open(id: number) {
    setListOpen(false);
    setOpenId(id);
  }

  const ideasButton =
    items.length > 0 ? (
      <Button
        label={`Голосовать · ${items.length}`}
        size="sm"
        isIconOnly={isPhone}
        icon={<Lightbulb size={16} />}
        onClick={() => setListOpen(true)}
      />
    ) : null;

  return (
    <SitePage
      actions={
        <HStack gap={2} vAlign="center">
          {canModerate ? (
            <Button label="Модерация" variant="ghost" size="sm" isIconOnly={isPhone} icon={<Inbox size={16} />} href={here('/admin')} />
          ) : null}
          {ideasButton}
        </HStack>
      }
    >
      {isWide && items.length > 0 ? <IdeaCloud items={items} isPaused={isListOpen || openId !== null} onOpen={open} /> : null}

      <VStack gap={6} className="fb-column">
        <VStack as="header" gap={3}>
          <Heading level={1} type="display-2" weight="bold" textWrap="balance" className="fb-title">
            Расскажите, что улучшить
          </Heading>
          <Text as="p" display="block" size="lg" color="secondary" textWrap="pretty">
            Сообщите о проблеме, предложите идею или поддержите чужую — это помогает решить, что войдёт
            в следующие версии ITMO.Widgets для Android и iPhone.
          </Text>
        </VStack>

        <section aria-label="Форма обратной связи">
          <Card padding={6} className="fb-form-card">
            {meta ? (
              <FeedbackForm meta={meta} launch={launch} onShowIdeas={() => setListOpen(true)} />
            ) : isMetaFailed ? (
              <LoadError title="Не удалось загрузить форму" onRetry={() => void loadMeta()} />
            ) : (
              <Center minHeight={320}>
                <Spinner size="lg" label="Загружаем форму" />
              </Center>
            )}
          </Card>
        </section>

        {!isWide && items.length > 0 ? (
          <IdeaStrip items={items.slice(0, 8)} total={items.length} onOpen={open} onAll={() => setListOpen(true)} />
        ) : null}
      </VStack>

      <Suspense>
        {isListOpen ? <AllIdeasDialog items={items} onOpen={open} onClose={() => setListOpen(false)} /> : null}
        {opened ? <IdeaDialog idea={opened} onClose={() => setOpenId(null)} /> : null}
      </Suspense>
    </SitePage>
  );
}
