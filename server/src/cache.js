// Tiny in-memory TTL cache with in-flight de-duplication:
// two people searching the same route at once cause one upstream fetch, not two.

export function createCache({ ttlMs = 5 * 60 * 1000, now = Date.now } = {}) {
  const entries = new Map(); // key -> { at, value }
  const inflight = new Map(); // key -> promise

  return {
    async get(key, load) {
      const hit = entries.get(key);
      if (hit && now() - hit.at < ttlMs) return { value: hit.value, cached: true, at: hit.at };
      if (inflight.has(key)) return inflight.get(key);
      const p = (async () => {
        try {
          const value = await load();
          const at = now();
          entries.set(key, { at, value });
          return { value, cached: false, at };
        } finally {
          inflight.delete(key);
        }
      })();
      inflight.set(key, p);
      return p;
    },
    clear() {
      entries.clear();
    },
  };
}
