/** Limitador de ventana fija por clave, en memoria. */
export function createRateLimiter({ max, windowMs, now = Date.now }) {
  const hits = new Map();
  return function allow(key) {
    const t = now();
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (v.reset <= t) hits.delete(k);
    }
    const cur = hits.get(key);
    if (!cur || cur.reset <= t) {
      hits.set(key, { count: 1, reset: t + windowMs });
      return true;
    }
    cur.count += 1;
    return cur.count <= max;
  };
}

/** Cache TTL con tope de entradas (descarta la mas antigua). */
export function createTtlCache({ ttlMs, maxEntries, now = Date.now }) {
  const store = new Map();
  return {
    get(key) {
      const e = store.get(key);
      if (!e) return undefined;
      if (e.exp <= now()) { store.delete(key); return undefined; }
      return e.value;
    },
    set(key, value) {
      if (store.size >= maxEntries) store.delete(store.keys().next().value);
      store.set(key, { value, exp: now() + ttlMs });
    },
  };
}
