import type { LucideIcon } from 'lucide-react';

import './shared.css';

interface Props {
  icon: LucideIcon;
  tone?: 'accent' | 'warning';
  /** `sm` is the 28 px tile of a compact row; the default is 36 px. */
  size?: 'sm';
  /** Plays a short pop, for example right after a vote. */
  isPopping?: boolean;
}

/** The rounded square with an icon that starts a row or a card (as `IconTile` on the main website). */
export function IconTile({ icon: TileIcon, tone, size, isPopping }: Props) {
  return (
    <span className="icon-tile" data-tone={tone} data-size={size} data-popping={isPopping || undefined}>
      <TileIcon size={size === 'sm' ? 16 : 18} />
    </span>
  );
}
