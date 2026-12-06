import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cachedQuery,
  clearQueryCache,
  invalidateQueryCache,
  setQueryCacheEnabledForTest
} from './queryCache';

describe('queryCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setQueryCacheEnabledForTest(true);
    clearQueryCache();
  });

  afterEach(() => {
    setQueryCacheEnabledForTest(null);
    clearQueryCache();
    vi.useRealTimers();
  });

  it('returns cached value within TTL and refetches after expiry', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second');

    expect(await cachedQuery('k', fetcher, 10_000)).toBe('first');
    expect(await cachedQuery('k', fetcher, 10_000)).toBe('first');
    expect(fetcher).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10_001);
    expect(await cachedQuery('k', fetcher, 10_000)).toBe('second');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent in-flight requests', async () => {
    let resolve!: (v: string) => void;
    const fetcher = vi.fn(
      () =>
        new Promise<string>((r) => {
          resolve = r;
        })
    );

    const p1 = cachedQuery('shared', fetcher, 10_000);
    const p2 = cachedQuery('shared', fetcher, 10_000);
    expect(fetcher).toHaveBeenCalledTimes(1);
    resolve('ok');
    expect(await Promise.all([p1, p2])).toEqual(['ok', 'ok']);
  });

  it('does not cache rejected fetches', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce('recovered');

    await expect(cachedQuery('fail', fetcher, 10_000)).rejects.toThrow('boom');
    expect(await cachedQuery('fail', fetcher, 10_000)).toBe('recovered');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('invalidates by prefix without affecting unrelated keys', async () => {
    const f1 = vi.fn().mockResolvedValueOnce('m1').mockResolvedValueOnce('m2');
    const f2 = vi.fn().mockResolvedValue('e1');

    expect(await cachedQuery('members:list', f1, 10_000)).toBe('m1');
    expect(await cachedQuery('events:list', f2, 10_000)).toBe('e1');

    invalidateQueryCache('members:');
    expect(await cachedQuery('members:list', f1, 10_000)).toBe('m2');
    expect(await cachedQuery('events:list', f2, 10_000)).toBe('e1');
    expect(f2).toHaveBeenCalledTimes(1);
  });

  it('prevents an invalidated in-flight response from repopulating stale data', async () => {
    let resolveStale!: (v: string) => void;
    const staleFetcher = vi.fn(
      () =>
        new Promise<string>((r) => {
          resolveStale = r;
        })
    );
    const freshFetcher = vi.fn().mockResolvedValue('fresh');

    const p = cachedQuery('members:list', staleFetcher, 10_000);
    invalidateQueryCache('members:');
    resolveStale('stale');
    expect(await p).toBe('stale');

    expect(await cachedQuery('members:list', freshFetcher, 10_000)).toBe('fresh');
    expect(freshFetcher).toHaveBeenCalledTimes(1);
  });
});
