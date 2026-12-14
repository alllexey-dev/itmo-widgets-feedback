import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';

import type { Idea } from '../lib/api';
import { when } from '../lib/format';
import { StatusToken } from '../shared/StatusToken';
import { VoteButtons } from '../shared/VoteButtons';
import { ideasStore } from './ideasStore';

/** The details of one idea with the vote. */
export default function IdeaDialog({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  return (
    <Dialog isOpen width={560} onOpenChange={(open) => !open && onClose()}>
      <Layout
        header={<DialogHeader title={idea.title} onOpenChange={onClose} />}
        content={
          <LayoutContent>
            <VStack gap={4}>
              <HStack gap={3} vAlign="center" wrap="wrap">
                <StatusToken status={idea.status} />
                <Text type="supporting" color="secondary">
                  Опубликована {when(idea.createdAt)}
                </Text>
              </HStack>
              {idea.body ? (
                <Text as="p" display="block" size="lg" className="fb-prewrap">
                  {idea.body}
                </Text>
              ) : null}
              <VStack gap={2} hAlign="start">
                <VoteButtons up={idea.ups} value={idea.myVote} size="md" onChange={(v) => void ideasStore.vote(idea.id, v)} />
                <Text type="supporting" color="secondary">
                  Голоса помогают решить, что делать в первую очередь
                </Text>
              </VStack>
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
