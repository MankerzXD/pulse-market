interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  storedAt: number;
}

const globalForCache = globalThis as unknown as {
  __marketBoardCache?: Map<string, CacheEntry<unknown>>;
};

const store =
  globalForCache.__marketBoardCache ??
  (globalForCache.__marketBoardCache = new Map<string, CacheEntry<unknown>>());

export function getFreshCache<T>(key: string): { value: T; storedAt: number } | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) return null;
  return { value: entry.value, storedAt: entry.storedAt };
}

export function getStaleCache<T>(key: string): { value: T; storedAt: number } | null {
  const entry = store.get(key) as CacheEntry<T> | undefined;
  if (!entry) return null;
  return { value: entry.value, storedAt: entry.storedAt };
}

export function setCache<T>(key: string, value: T, ttlMs: number): void {
  const now = Date.now();
  store.set(key, {
    value,
    storedAt: now,
    expiresAt: now + ttlMs,
  });
}
