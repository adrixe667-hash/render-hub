import { createRateLimiter, createTtlCache } from "../lib/limits.js";

export function createMapsHandler() {
  const allow = createRateLimiter({ max: 300, windowMs: 60_000 });
  const cache = createTtlCache({ ttlMs: 60_000, maxEntries: 500 });
  const re = /^\/maps\/traffic\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.png$/;

  return async function handleMaps(cfg, req, res, url, _readBody, send, clientIp) {
    const m = re.exec(url.pathname);
    if (!m) return send(res, 404, { error: "no_encontrado" });
    const origin = req.headers.origin;
    if (origin && !cfg.allowedOrigins.includes(origin)) return send(res, 403, { error: "origen" });
    const headers = origin
      ? { "access-control-allow-origin": origin, "access-control-allow-methods": "GET, OPTIONS", vary: "Origin" }
      : {};
    if (req.method === "OPTIONS") return send(res, 204, "", "text/plain", headers);
    if (req.method !== "GET") return send(res, 405, { error: "metodo" }, "application/json", headers);
    if (!cfg.tomtomKey) return send(res, 503, { error: "no_configurado" }, "application/json", headers);
    const [z, x, y] = m.slice(1).map(Number);
    const max = 2 ** z;
    if (z > 22 || x >= max || y >= max) return send(res, 400, { error: "tile_invalido" }, "application/json", headers);
    if (!allow(clientIp)) return send(res, 429, { error: "limite" }, "application/json", headers);
    const key = `${z}/${x}/${y}`;
    let buf = cache.get(key);
    if (!buf) {
      try {
        const r = await cfg.fetch(
          `https://api.tomtom.com/traffic/map/4/tile/flow/relative/${key}.png?key=${encodeURIComponent(cfg.tomtomKey)}`,
          { signal: AbortSignal.timeout(8000) });
        if (!r.ok) return send(res, 502, { error: "upstream" }, "application/json", headers);
        buf = Buffer.from(await r.arrayBuffer());
        cache.set(key, buf);
      } catch { return send(res, 504, { error: "timeout" }, "application/json", headers); }
    }
    return send(res, 200, buf, "image/png", { ...headers, "cache-control": "public, max-age=60" });
  };
}
