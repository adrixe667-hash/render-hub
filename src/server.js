import { createServer } from "node:http";
import { createWebhooksHandler } from "./routes/webhooks.js";
import { handlePdf } from "./routes/pdf.js";
import { createMapsHandler } from "./routes/maps.js";
import { createStatusHandler } from "./routes/status.js";

const MAX_BODY = 1_000_000;
const HARD_CUTOFF = 4_000_000;

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = Number(req.headers["content-length"] || 0) > MAX_BODY;
    req.on("data", (c) => {
      size += c.length;
      if (size > HARD_CUTOFF) {
        reject(Object.assign(new Error("grande"), { code: 413, destroy: true }));
        req.destroy();
        return;
      }
      if (size > MAX_BODY) tooLarge = true;
      if (!tooLarge) chunks.push(c);
    });
    req.on("end", () => {
      if (tooLarge) reject(Object.assign(new Error("grande"), { code: 413 }));
      else resolve(Buffer.concat(chunks));
    });
    req.on("error", reject);
  });
}

function send(res, status, payload, type = "application/json", extra = {}) {
  if (res.headersSent) return;
  const body = Buffer.isBuffer(payload) ? payload
    : type === "application/json" ? Buffer.from(JSON.stringify(payload)) : Buffer.from(String(payload));
  res.writeHead(status, { "content-type": type, "content-length": body.length, "x-content-type-options": "nosniff", ...extra });
  res.end(body);
}

export function createApp(cfg) {
  const stats = {
    whatsapp: { ok: 0, skipped: 0, err: 0 },
    telegram: { ok: 0, err: 0 },
  };
  const webhooks = createWebhooksHandler(stats);
  const maps = createMapsHandler();
  const status = createStatusHandler();
  return createServer(async (req, res) => {
    const url = new URL(req.url, "http://hub");
    // Render agrega la IP real al final de X-Forwarded-For.
    const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean);
    const ip = xff.at(-1) || req.socket.remoteAddress || "?";
    try {
      if (url.pathname === "/health") return send(res, 200, { ok: true, stats });
      if (url.pathname.startsWith("/webhooks/")) return await webhooks(cfg, req, res, url, readBody, send);
      if (url.pathname.startsWith("/pdf/")) return await handlePdf(cfg, req, res, url, readBody, send);
      if (url.pathname.startsWith("/maps/")) return await maps(cfg, req, res, url, readBody, send, ip);
      if (url.pathname === "/status") return await status(cfg, req, res, url, readBody, send);
      return send(res, 404, { error: "no_encontrado" });
    } catch (e) {
      if (e?.code === 413) {
        return send(res, 413, { error: "cuerpo_grande" }, "application/json", { connection: "close" });
      }
      console.error("[hub] error interno:", e?.name);
      return send(res, 500, { error: "interno" });
    }
  });
}
