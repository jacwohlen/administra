/**
 * Short-lived, browser-only in-memory query cache with in-flight request
 * deduplication.
 *
 * - Never active during SSR (prevents cross-request data leaks).
 * - Disabled by default under Vitest so existing unit tests that mock
 *   `supabaseClient` across calls in one test stay isolated; `queryCache.test.ts`
 *   explicitly enables it via `setQueryCacheEnabledForTest()`.
 * - Never caches rejected promises (errors always retry).
 * - Cleared automatically on sign-out / auth changes via `clearQueryCache()`,
 *   and selectively invalidated after mutations via `invalidateQueryCache()`.
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const entries = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const generations = new Map<string, number>();

let testOverride: boolean | null = null;

/** For `queryCache.test.ts` only. */
export function setQueryCacheEnabledForTest(enabled: boolean | null): void {
  testOverride = enabled;
}

function isEnabled(): boolean {
  if (testOverride !== null) return testOverride;
  if (typeof window === 'undefined') return false;
  if (import.meta.env?.VITEST) return false;
  return true;
}

/**
 * Returns a fresh cached result immediately, joins an identical in-flight
 * request, or runs `fetcher` and caches its resolved value for `ttlMs`.
 */
export function cachedQuery<T>(key: string, fetcher: () => Promise<T>, ttlMs = 30_000): Promise<T> {
  if (!isEnabled() || ttlMs <= 0) {
    return fetcher();
  }

  const now = Date.now();
  const hit = entries.get(key);
  if (hit && hit.expiresAt > now) {
    return Promise.resolve(hit.value as T);
  }

  const pending = inflight.get(key);
  if (pending) {
    return pending as Promise<T>;
  }

  const gen = generations.get(key) ?? 0;
  const promise = fetcher()
    .then((value) => {
      if ((generations.get(key) ?? 0) === gen) {
        entries.set(key, { value, expiresAt: Date.now() + ttlMs });
      }
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === promise) {
        inflight.delete(key);
      }
    });

  inflight.set(key, promise);
  return promise;
}

/**
 * Drops cached entries (and prevents stale in-flight responses from writing
 * back) for `prefix` (or all entries when omitted).
 */
export function invalidateQueryCache(prefix?: string): void {
  if (!prefix) {
    clearQueryCache();
    return;
  }
  for (const key of [...entries.keys()]) {
    if (key.startsWith(prefix)) entries.delete(key);
  }
  for (const key of [...inflight.keys()]) {
    if (key.startsWith(prefix)) {
      inflight.delete(key);
      generations.set(key, (generations.get(key) ?? 0) + 1);
    }
  }
}

/** Clears every cached entry and detaches all in-flight writes (e.g. on sign-out). */
export function clearQueryCache(): void {
  entries.clear();
  for (const key of inflight.keys()) {
    generations.set(key, (generations.get(key) ?? 0) + 1);
  }
  inflight.clear();
}
