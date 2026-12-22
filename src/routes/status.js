import { createTtlCache } from "../lib/limits.js";

export function createStatusHandler() {
  const cache = createTtlCache({ ttlMs: 30_000, maxEntries: 1 });
  return async function handleStatus(cfg, req, res, url, _rb, send) {
    if (url.pathname !== "/status") return send(res, 404, { error: "no_encontrado" });
    if (req.method !== "GET") return send(res, 405, { error: "metodo" });
    let out = cache.get("s");
    if (!out) {
      const services = await Promise.all(cfg.statusTargets.map(async ({ name, url: target }) => {
        const t0 = Date.now();
        try {
          const r = await cfg.fetch(target, { method: "GET", signal: AbortSignal.timeout(5000) });
          return { name, ok: r.ok, status: r.status, ms: Date.now() - t0 };
        } catch { return { name, ok: false, status: 0, ms: Date.now() - t0 }; }
      }));
      out = { ok: services.every((s) => s.ok), checkedAt: new Date().toISOString(), services };
      cache.set("s", out);
    }
    return send(res, out.ok ? 200 : 503, out);
  };
}
