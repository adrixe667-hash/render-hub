import { safeEqual, verifyMetaSignature } from "../lib/security.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function forward(cfg, url, rawBody, extraHeaders = {}) {
  if (!url) return;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const r = await cfg.fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...extraHeaders },
        body: rawBody,
        signal: AbortSignal.timeout(25_000),
      });
      if (r.ok) return;
      console.error(`[webhooks] n8n respondio ${r.status} (intento ${attempt + 1})`);
      if (r.status < 500) return;
    } catch (e) {
      console.error(`[webhooks] fallo al reenviar (intento ${attempt + 1}): ${e?.name || "Error"}`);
    }
    if (attempt === 0 && cfg.forwardRetryDelayMs > 0) await sleep(cfg.forwardRetryDelayMs);
  }
}

export async function handleWebhooks(cfg, req, res, url, readBody, send) {
  if (url.pathname === "/webhooks/whatsapp") {
    const w = cfg.whatsapp;
    if (!w.appSecret || !w.verifyToken) return send(res, 503, { error: "no_configurado" });
    if (req.method === "GET") {
      const ok = url.searchParams.get("hub.mode") === "subscribe" &&
        safeEqual(url.searchParams.get("hub.verify_token") || "", w.verifyToken);
      if (!ok) return send(res, 403, { error: "forbidden" });
      return send(res, 200, url.searchParams.get("hub.challenge") || "", "text/plain");
    }
    if (req.method === "POST") {
      const raw = await readBody(req);
      const sig = String(req.headers["x-hub-signature-256"] || "");
      if (!verifyMetaSignature(raw, sig, w.appSecret)) {
        return send(res, 401, { error: "firma_invalida" });
      }
      send(res, 200, { ok: true }); // Meta exige respuesta rapida
      const extra = { "x-hub-signature-256": sig };
      if (w.proxySecret) extra["x-nucleo-proxy"] = w.proxySecret;
      void forward(cfg, w.n8nUrl, raw, extra);
      return;
    }
    return send(res, 405, { error: "metodo" });
  }
  if (url.pathname === "/webhooks/telegram") {
    const t = cfg.telegram;
    if (!t.secret) return send(res, 503, { error: "no_configurado" });
    if (req.method !== "POST") return send(res, 405, { error: "metodo" });
    const raw = await readBody(req);
    if (!safeEqual(String(req.headers["x-telegram-bot-api-secret-token"] || ""), t.secret)) {
      return send(res, 401, { error: "secreto_invalido" });
    }
    send(res, 200, { ok: true });
    void forward(cfg, t.n8nUrl, raw);
    return;
  }
  return send(res, 404, { error: "no_encontrado" });
}
