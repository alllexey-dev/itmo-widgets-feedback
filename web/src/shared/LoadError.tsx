import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { CircleAlert } from 'lucide-react';

/** A block that could not be loaded, with a retry when there is one. */
export function LoadError({
  title,
  description = 'Проверьте интернет и попробуйте ещё раз',
  retryLabel = 'Повторить',
  onRetry,
}: {
  title: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <EmptyState
      icon={<CircleAlert size={32} />}
      title={title}
      description={description}
      actions={onRetry ? <Button label={retryLabel} variant="secondary" onClick={onRetry} /> : undefined}
    />
  );
}
