import { Token } from '@astryxdesign/core/Token';

import type { IdeaStatus } from '../lib/api';
import { ideaStatusLabels } from '../lib/labels';

/** The status of an idea: Голосование, Запланировано, В работе, Готово. */
export function StatusToken({ status }: { status: IdeaStatus }) {
  const { label, icon: Icon, tone } = ideaStatusLabels[status];
  return <Token label={label} color={tone} size="sm" icon={<Icon size={14} />} />;
}
