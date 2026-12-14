import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Star } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { Idea } from '../lib/api';
import { ideaStatusLabels } from '../lib/labels';
import { IconTile } from '../shared/IconTile';
import { StatusToken } from '../shared/StatusToken';
import { VoteButtons, type VoteValue } from '../shared/VoteButtons';
import { ideasStore } from './ideasStore';

/** One idea: status, title, votes. The whole card opens the details; the icon pops when the user votes. */
export function IdeaCard({
  idea,
  isTop = false,
  isFloating = false,
  onOpen,
}: {
  idea: Idea;
  isTop?: boolean;
  /** Raised above the page, for the cards of the cloud. */
  isFloating?: boolean;
  onOpen: () => void;
}) {
  const [isPopping, setPopping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function vote(value: VoteValue) {
    void ideasStore.vote(idea.id, value);
    clearTimeout(timer.current);
    setPopping(false);
    // A frame later, so a second vote restarts the animation.
    requestAnimationFrame(() => setPopping(true));
    timer.current = setTimeout(() => setPopping(false), 700);
  }

  return (
    <ClickableCard label={`Подробнее: ${idea.title}`} onClick={onOpen} padding={4} elevation={isFloating ? 'med' : 'none'} className="fb-idea-card" data-top={isTop || undefined}>
      <VStack gap={3}>
        <HStack gap={2} hAlign="between" vAlign="center">
          <IconTile icon={isTop ? Star : ideaStatusLabels[idea.status].icon} tone={isTop ? 'accent' : undefined} isPopping={isPopping} />
          <StatusToken status={idea.status} />
        </HStack>
        <VStack gap={1}>
          <Heading level={3} maxLines={3} hasTruncateTooltip={false} wordBreak="break-word">
            {idea.title}
          </Heading>
          {idea.body ? (
            <Text color="secondary" maxLines={2} hasTruncateTooltip={false} wordBreak="break-word">
              {idea.body}
            </Text>
          ) : null}
        </VStack>
        <HStack>
          <VoteButtons up={idea.ups} value={idea.myVote} onChange={vote} />
        </HStack>
      </VStack>
    </ClickableCard>
  );
}
