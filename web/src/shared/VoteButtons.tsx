import { ToggleButton, ToggleButtonGroup } from '@astryxdesign/core/ToggleButton';
import { ThumbsDown, ThumbsUp } from 'lucide-react';

export type VoteValue = -1 | 0 | 1;

/**
 * Like and dislike of an idea. Visitors see the number of likes only: dislikes reach the moderator but
 * are not shown. Pressing the cast vote again takes it back.
 */
export function VoteButtons({
  up,
  value,
  size = 'sm',
  onChange,
}: {
  up: number;
  value: VoteValue;
  size?: 'sm' | 'md';
  onChange: (value: VoteValue) => void;
}) {
  const iconSize = size === 'sm' ? 16 : 18;
  return (
    <ToggleButtonGroup
      label="Голосование"
      size={size}
      value={value === 0 ? null : String(value)}
      onChange={(next) => onChange(next === '1' ? 1 : next === '-1' ? -1 : 0)}
    >
      <ToggleButton value="1" label={`Поддержать: ${up}`} tooltip="Поддержать"
        icon={<ThumbsUp size={iconSize} />}
        pressedIcon={<ThumbsUp size={iconSize} fill="currentColor" />}
      >
        <span className="vote-count">{up}</span>
      </ToggleButton>
      <ToggleButton
        value="-1"
        label="Против"
        isIconOnly
        icon={<ThumbsDown size={iconSize} />}
        pressedIcon={<ThumbsDown size={iconSize} fill="currentColor" />}
      />
    </ToggleButtonGroup>
  );
}
