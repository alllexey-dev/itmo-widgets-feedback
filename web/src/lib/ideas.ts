import { api, ApiError, type Idea } from './api';
import { applyVote } from './votes';

export type IdeasState = { items: Idea[]; status: 'loading' | 'ready' | 'error' };

/**
 * Public ideas shared by the floating cloud, the strip and the full list, so a vote shows up everywhere.
 * React reads it with `useSyncExternalStore` (`useIdeas`); a snapshot is replaced, never mutated.
 */
export class IdeasStore {
  #state: IdeasState = { items: [], status: 'loading' };
  #listeners = new Set<() => void>();

  /** Called with the text of a failed vote, for a toast. */
  onError: (text: string) => void = () => {};

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  };

  getSnapshot = () => this.#state;

  async load(): Promise<void> {
    try {
      const { ideas } = await api<{ ideas: Idea[] }>('/api/ideas');
      this.#set({ items: ideas, status: 'ready' });
    } catch {
      if (this.#state.status !== 'ready') this.#set({ ...this.#state, status: 'error' });
    }
  }

  byId(id: number): Idea | undefined {
    return this.#state.items.find((i) => i.id === id);
  }

  /** Optimistic: the tally changes at once and goes back if the server refuses. */
  async vote(id: number, value: -1 | 0 | 1): Promise<void> {
    const before = this.byId(id);
    if (!before) return;
    this.#replace(applyVote(before, value));
    try {
      this.#replace(await api<Idea>(`/api/ideas/${id}/vote`, { method: 'POST', body: { value } }));
    } catch (e) {
      this.#replace(before);
      this.onError(voteError(e));
    }
  }

  #replace(idea: Idea) {
    this.#set({ ...this.#state, items: this.#state.items.map((i) => (i.id === idea.id ? idea : i)) });
  }

  #set(next: IdeasState) {
    this.#state = next;
    for (const listener of this.#listeners) listener();
  }
}

export function voteError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'vote_limit') return 'Из вашей сети уже слишком много голосов за эту идею';
    if (e.code === 'rate_limited') return 'Слишком часто — попробуйте через минуту';
    if (e.code === 'not_found') return 'Эта идея больше не принимает голоса';
  }
  return 'Не удалось сохранить голос';
}
