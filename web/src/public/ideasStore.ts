import { useSyncExternalStore } from 'react';

import { IdeasStore, type IdeasState } from '../lib/ideas';

/** The one store of public ideas: the cloud, the strip and both dialogs read it. */
export const ideasStore = new IdeasStore();

export function useIdeas(): IdeasState {
  return useSyncExternalStore(ideasStore.subscribe, ideasStore.getSnapshot);
}
