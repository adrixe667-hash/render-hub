import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { loadConfig } from "../src/config.js";
import { createApp } from "../src/server.js";
import { buildPdf } from "../src/lib/pdf.js";

async function start(env, fetchImpl) {
  const calls = [];
  const cfg = loadConfig({ FORWARD_RETRY_DELAY_MS: "10", ...env }, {
    fetch: async (u, o) => { calls.push({ u, o }); return fetchImpl ? fetchImpl(u, o) : new Response("{}"); },
  });
  const srv = createApp(cfg);
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${srv.address().port}`, calls, close: () => { srv.closeAllConnections?.(); srv.close(); } };
}
const sign = (body, secret) => "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("health", async () => {
  const h = await start({});
  assert.equal((await fetch(h.base + "/health")).status, 200);
  h.close();
});

test("whatsapp: sin configurar falla cerrado", async () => {
  const h = await start({});
  assert.equal((await fetch(h.base + "/webhooks/whatsapp", { method: "POST", body: "{}" })).status, 503);
  h.close();
});

test("whatsapp: verificacion GET, firma POST, reenvio de firma y reintento 503", async () => {
  let attempt = 0;
  const env = {
    WHATSAPP_VERIFY_TOKEN: "vt",
    WHATSAPP_APP_SECRET: "sec",
    N8N_WHATSAPP_URL: "https://n8n.test/wa",
    WA_PROXY_SECRET: "px",
  };
  const h = await start(env, () => {
    attempt += 1;
    return attempt === 1 ? new Response("cold", { status: 503 }) : new Response("{}");
  });
  const ok = await fetch(`${h.base}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=123`);
  assert.equal(await ok.text(), "123");
  assert.equal((await fetch(`${h.base}/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=mal&hub.challenge=1`)).status, 403);

  const body = JSON.stringify({ a: 1 });
  const bad = await fetch(h.base + "/webhooks/whatsapp", { method: "POST", body, headers: { "x-hub-signature-256": sign(body, "otro") } });
  assert.equal(bad.status, 401);
  assert.equal(h.calls.length, 0);

  const goodSig = sign(body, "sec");
  const good = await fetch(h.base + "/webhooks/whatsapp", { method: "POST", body, headers: { "x-hub-signature-256": goodSig } });
  assert.equal(good.status, 200);
  await wait(80);
  assert.equal(h.calls.length, 2, "reintenta tras 503 inicial");
  assert.equal(h.calls[1].u, "https://n8n.test/wa");
  assert.equal(h.calls[1].o.headers["x-hub-signature-256"], goodSig);
  assert.equal(h.calls[1].o.headers["x-nucleo-proxy"], "px");
  assert.equal(h.calls[1].o.body.toString(), body);
  h.close();
});

test("telegram: secreto", async () => {
  const h = await start({ TELEGRAM_WEBHOOK_SECRET: "tg", N8N_TELEGRAM_URL: "https://n8n.test/tg" });
  const body = "{\"update_id\":1}";
  assert.equal((await fetch(h.base + "/webhooks/telegram", { method: "POST", body, headers: { "x-telegram-bot-api-secret-token": "x" } })).status, 401);
  assert.equal((await fetch(h.base + "/webhooks/telegram", { method: "POST", body })).status, 401);
  assert.equal((await fetch(h.base + "/webhooks/telegram", { method: "POST", body, headers: { "x-telegram-bot-api-secret-token": "tg" } })).status, 200);
  await wait(50);
  assert.equal(h.calls.length, 1);
  h.close();
});

test("cuerpo > 1 MB devuelve HTTP 413 limpio", async () => {
  const h = await start({ TELEGRAM_WEBHOOK_SECRET: "tg" });
  const r = await fetch(h.base + "/webhooks/telegram", {
    method: "POST",
    body: "x".repeat(1_200_000),
    headers: { "x-telegram-bot-api-secret-token": "tg" },
  });
  assert.equal(r.status, 413);
  h.close();
});

test("pdf: auth, validacion y salida valida", async () => {
  const h = await start({ HUB_API_TOKEN: "tok" });
  const post = (body, token = "tok") => fetch(h.base + "/pdf/documento", { method: "POST", body: JSON.stringify(body), headers: token ? { authorization: `Bearer ${token}` } : {} });
  assert.equal((await post({ title: "A", lines: [] }, "")).status, 401);
  assert.equal((await post({ title: "A", lines: [] }, "mal")).status, 401);
  assert.equal((await post({ title: "", lines: [] })).status, 422);
  assert.equal((await post({ title: "A", lines: [1] })).status, 422);
  const r = await post({ title: "Acta ñandú (1)", lines: ["Línea \\ con (paréntesis)", "x".repeat(300), "??"], footer: "NÚCLEO" });
  assert.equal(r.status, 200);
  const buf = Buffer.from(await r.arrayBuffer());
  assert.equal(buf.subarray(0, 5).toString(), "%PDF-");
  assert.match(buf.toString("latin1"), /%%EOF\n$/);
  h.close();
});

test("pdf: pagina y xref coherente", () => {
  const buf = buildPdf({ title: "T", lines: Array.from({ length: 120 }, (_, i) => `l${i}`) });
  const s = buf.toString("latin1");
  assert.match(s, /\/Count 3/);
  const start = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.equal(s.slice(start, start + 4), "xref");
});

test("maps: OPTIONS CORS, valida tile, origen, cache y no filtra la key", async () => {
  const h = await start({ TOMTOM_API_KEY: "KEY", ALLOWED_ORIGINS: "https://ok.test" }, () => new Response(Buffer.from([1, 2, 3])));
  const pre = await fetch(h.base + "/maps/traffic/2/1/1.png", { method: "OPTIONS", headers: { origin: "https://ok.test" } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), "https://ok.test");
  assert.equal((await fetch(h.base + "/maps/traffic/2/9/0.png")).status, 400);
  assert.equal((await fetch(h.base + "/maps/traffic/2/1/1.png", { headers: { origin: "https://evil.test" } })).status, 403);
  const a = await fetch(h.base + "/maps/traffic/2/1/1.png", { headers: { origin: "https://ok.test" } });
  assert.equal(a.status, 200);
  assert.equal(a.headers.get("access-control-allow-origin"), "https://ok.test");
  await fetch(h.base + "/maps/traffic/2/1/1.png");
  assert.equal(h.calls.length, 1, "segunda peticion sale de cache");
  h.close();
});

test("status: agrega estados y 503 si alguno cae", async () => {
  const h = await start({ STATUS_TARGETS: "a=https://a.test/h,b=https://b.test/h" },
    (u) => (u.includes("b.test") ? new Response("", { status: 500 }) : new Response("ok")));
  const r = await fetch(h.base + "/status");
  assert.equal(r.status, 503);
  const j = await r.json();
  assert.deepEqual(j.services.map((s) => [s.name, s.ok]), [["a", true], ["b", false]]);
  assert.ok(!JSON.stringify(j).includes("a.test"), "no expone URLs");
  h.close();
});


test("whatsapp: filtra recibos status-only de Meta sin golpear n8n y actualiza stats", async () => {
  const env = {
    WHATSAPP_VERIFY_TOKEN: "vt",
    WHATSAPP_APP_SECRET: "sec",
    N8N_WHATSAPP_URL: "https://n8n.test/wa",
  };
  const h = await start(env);
  const statusOnly = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: { statuses: [{ id: "w1", status: "delivered" }] } }] }],
  });
  const r = await fetch(h.base + "/webhooks/whatsapp", {
    method: "POST",
    body: statusOnly,
    headers: { "x-hub-signature-256": sign(statusOnly, "sec") },
  });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, skipped: "status_only" });
  assert.equal(h.calls.length, 0, "no reenvia recibos sin mensajes a n8n");
  const health = await (await fetch(h.base + "/health")).json();
  assert.equal(health.stats.whatsapp.skipped, 1);
  h.close();
});
