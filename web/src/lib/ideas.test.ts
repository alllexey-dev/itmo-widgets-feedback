import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Idea } from './api';
import { IdeasStore } from './ideas';

const idea: Idea = { id: 7, title: 'Идея', body: '', status: 'open', ups: 3, myVote: 0, createdAt: '2026-10-07T00:00:00Z' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function loaded() {
  const store = new IdeasStore();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(200, { ideas: [idea] })));
  await store.load();
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('IdeasStore.vote', () => {
  it('counts the vote at once and takes the server answer', async () => {
    const store = await loaded();
    let answer: (r: Response) => void = () => {};
    const fetch = vi.fn(() => new Promise<Response>((resolve) => (answer = resolve)));
    vi.stubGlobal('fetch', fetch);
    const voting = store.vote(7, 1);
    expect(store.byId(7)).toMatchObject({ ups: 4, myVote: 1 });
    answer(json(200, { ...idea, ups: 10, myVote: 1 }));
    await voting;
    expect(store.byId(7)).toMatchObject({ ups: 10, myVote: 1 });
    expect(fetch).toHaveBeenCalledWith('/api/ideas/7/vote', expect.objectContaining({ method: 'POST', body: '{"value":1}' }));
  });

  it('goes back and says why when the server refuses', async () => {
    const store = await loaded();
    const onError = vi.fn();
    store.onError = onError;
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json(429, { code: 'vote_limit', message: 'limit' })));
    await store.vote(7, 1);
    expect(store.byId(7)).toMatchObject({ ups: 3, myVote: 0 });
    expect(onError).toHaveBeenCalledWith('Из вашей сети уже слишком много голосов за эту идею');
  });

  it('keeps loaded ideas when a reload fails', async () => {
    const store = await loaded();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('offline')));
    await store.load();
    expect(store.getSnapshot()).toMatchObject({ status: 'ready', items: [idea] });
  });
});
