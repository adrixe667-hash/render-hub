export function loadConfig(env = process.env, overrides = {}) {
  const list = (v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []);
  const targets = list(env.STATUS_TARGETS).map((p) => {
    const i = p.indexOf("=");
    return i > 0 ? { name: p.slice(0, i), url: p.slice(i + 1) } : null;
  }).filter(Boolean);
  return {
    port: Number(env.PORT) || 10000,
    apiToken: env.HUB_API_TOKEN || "",
    whatsapp: {
      verifyToken: env.WHATSAPP_VERIFY_TOKEN || "",
      appSecret: env.WHATSAPP_APP_SECRET || "",
      n8nUrl: env.N8N_WHATSAPP_URL || "",
      proxySecret: env.WA_PROXY_SECRET || "",
    },
    telegram: {
      secret: env.TELEGRAM_WEBHOOK_SECRET || "",
      n8nUrl: env.N8N_TELEGRAM_URL || "",
    },
    tomtomKey: env.TOMTOM_API_KEY || "",
    allowedOrigins: list(env.ALLOWED_ORIGINS),
    statusTargets: targets,
    forwardRetryDelayMs: Number(env.FORWARD_RETRY_DELAY_MS ?? 2000),
    fetch: globalThis.fetch,
    ...overrides,
  };
}
