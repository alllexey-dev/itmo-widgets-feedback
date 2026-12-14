import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack, VStack } from '@astryxdesign/core/Stack';

import type { Idea } from '../lib/api';
import { IdeaCard } from './IdeaCard';

/** Below the form on narrow screens: the best-supported ideas in a row that scrolls sideways. */
export function IdeaStrip({ items, total, onOpen, onAll }: { items: Idea[]; total: number; onOpen: (id: number) => void; onAll: () => void }) {
  return (
    <VStack as="section" gap={2} aria-labelledby="strip-title" className="fb-strip">
      <HStack gap={2} hAlign="between" vAlign="center">
        <Heading level={2} id="strip-title">
          Идеи, за которые голосуют
        </Heading>
        <Button className="fb-strip-all" label={`Все · ${total}`} variant="ghost" onClick={onAll} />
      </HStack>
      <ul className="fb-strip-row">
        {items.map((it, i) => (
          <li key={it.id}>
            <IdeaCard idea={it} isTop={i === 0 && it.ups > 0} onOpen={() => onOpen(it.id)} />
          </li>
        ))}
      </ul>
    </VStack>
  );
}
