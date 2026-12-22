# render-hub

Servicio HTTP unico para Render (plan gratis) que descarga trabajo a n8n. Node >= 20, **sin dependencias** (`node --test test/*.test.js`). Fuera de alcance por decision del usuario: todo lo de Grimorio Medico.

| Ruta | Uso | Proteccion |
|---|---|---|
| `GET /health` | Health check de Render | publica |
| `GET/POST /webhooks/whatsapp` | Verificacion Meta y eventos; valida `X-Hub-Signature-256`, responde 200 y reenvia a `N8N_WHATSAPP_URL` | HMAC con `WHATSAPP_APP_SECRET`; 503 si no hay config |
| `POST /webhooks/telegram` | `setWebhook` con `secret_token`; reenvia a `N8N_TELEGRAM_URL` | cabecera `X-Telegram-Bot-Api-Secret-Token` |
| `POST /pdf/documento` | `{title, lines[], footer}` -> PDF A4 de texto (actas, cotizaciones NUCLEO/Lumbre) | `Authorization: Bearer HUB_API_TOKEN` |
| `GET /maps/traffic/{z}/{x}/{y}.png` | Proxy de tiles de trafico TomTom con cache 60 s; la key no sale del servidor | allowlist `ALLOWED_ORIGINS` + 300 req/min por IP |
| `GET /status` | Estado agregado de `STATUS_TARGETS` (no expone URLs); 503 si alguno cae | publica, cache 30 s |

## Notas
- Las URLs de n8n deben ser webhooks de **produccion**. El hub responde antes de reenviar; si n8n esta dormido el reenvio puede fallar (se registra el error, sin reintentos). Mantener el keep-alive de Cloudflare.
- Texto del PDF en Latin-1: caracteres fuera de ese rango salen como `?`.
- Un solo servicio para no exceder las 750 h/mes gratuitas del workspace.
- Cola de reels con ffmpeg, sync del POS Lumbre y MCP del grafo: pendientes (fases 6, 8, 9), requieren decision o plan de pago.

## Despliegue (requiere autorizacion del usuario)
1. Repo con `render-hub/` conectado a Render y Blueprint `render.yaml`.
2. Cargar secretos en el dashboard.
3. WhatsApp: callback `https://<servicio>/webhooks/whatsapp`. Telegram: `setWebhook` con `url` y `secret_token`.
4. Anadir `https://<servicio>/health` a la malla keep-alive.
