import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Item } from '@astryxdesign/core/Item';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { List } from '@astryxdesign/core/List';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Lightbulb } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { Idea } from '../lib/api';
import { StatusToken } from '../shared/StatusToken';
import { VoteButtons } from '../shared/VoteButtons';
import { ideasStore } from './ideasStore';

type Order = 'top' | 'new' | 'done';
const orders: { value: Order; label: string }[] = [
  { value: 'top', label: 'Популярные' },
  { value: 'new', label: 'Новые' },
  { value: 'done', label: 'Сделано' },
];

function sorted(list: Idea[], order: Order): number[] {
  const pick = order === 'done' ? list.filter((i) => i.status === 'done') : list.filter((i) => i.status !== 'done');
  pick.sort(order === 'new' ? (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) : (a, b) => b.ups - a.ups);
  return pick.map((i) => i.id);
}

/** Every published idea with sorting; a row opens the same details dialog as a card. */
export default function AllIdeasDialog({ items, onOpen, onClose }: { items: Idea[]; onOpen: (id: number) => void; onClose: () => void }) {
  const [order, setOrder] = useState<Order>('top');
  // Sorted once per order change or a change of the set of ideas, not on every vote, so rows do not jump
  // under the pointer while people vote.
  const idSet = items.map((i) => i.id).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `items` changes on every vote on purpose
  const frozen = useMemo(() => sorted(items, order), [order, idSet]);
  const rows = frozen.map((id) => items.find((i) => i.id === id)).filter((i): i is Idea => !!i);

  return (
    <Dialog isOpen width={720} onOpenChange={(open) => !open && onClose()}>
      <Layout
        header={
          <DialogHeader
            title="Идеи"
            subtitle="Голосуйте за то, что нужно вам: это помогает решить, что делать дальше"
            onOpenChange={onClose}
          />
        }
        content={
          <LayoutContent>
            <VStack gap={4}>
              <HStack>
                <SegmentedControl label="Порядок" size="sm" value={order} onChange={(value) => setOrder(value as Order)}>
                  {orders.map((o) => (
                    <SegmentedControlItem key={o.value} value={o.value} label={o.label} />
                  ))}
                </SegmentedControl>
              </HStack>
              {rows.length === 0 ? (
                <EmptyState
                  icon={<Lightbulb size={32} />}
                  title={order === 'done' ? 'Пока ничего не сделано' : 'Идей пока нет'}
                  description={
                    order === 'done'
                      ? 'Здесь появятся идеи, которые уже вошли в приложение'
                      : 'Предложите первую — форма прямо под этим окном'
                  }
                  isCompact
                />
              ) : (
                <List hasDividers edge="flush" aria-label="Идеи">
                  {rows.map((it) => (
                    <IdeaRow key={it.id} idea={it} onOpen={() => onOpen(it.id)} />
                  ))}
                </List>
              )}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="Закрыть" variant="ghost" onClick={onClose} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

function IdeaRow({ idea, onOpen }: { idea: Idea; onOpen: () => void }) {
  return (
    <Item
      as="li"
      align="start"
      className="fb-idea-row"
      onClick={onOpen}
      label={
        <span className="fb-idea-row-head">
          <StatusToken status={idea.status} />
          <span className="fb-idea-row-title">{idea.title}</span>
        </span>
      }
      description={idea.body || undefined}
      descriptionLines={2}
      endContent={<VoteButtons up={idea.ups} value={idea.myVote} onChange={(v) => void ideasStore.vote(idea.id, v)} />}
    />
  );
}
