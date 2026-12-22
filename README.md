# render-hub

Servicio HTTP único desplegado en Render (`https://render-hub-yk8x.onrender.com`, región `virginia` junto a `nucleo-n8n`) para descargar trabajo de n8n. Node >= 20, **cero dependencias** (`node --test test/*.test.js` · 10/10 pruebas). Fuera de alcance por decisión del usuario: Grimorio Médico.

- **Producción:** `https://render-hub-yk8x.onrender.com` (`srv-dcl0ohmq1p3s73dnhd30`)
- **Repositorio GitHub:** `https://github.com/adrixe667-hash/render-hub`

| Ruta | Uso | Protección |
|---|---|---|
| `GET /health` | Health check de Render + contadores `stats` (`whatsapp`, `telegram`) | pública (`nosniff`) |
| `GET/POST /webhooks/whatsapp` | Verificación Meta y eventos; valida `X-Hub-Signature-256`, filtra recibos `status-only` sin mensajes en el borde, responde 200 inmediato y reenvía con reintento + `x-hub-signature-256` / `x-nucleo-proxy` a `N8N_WHATSAPP_URL` | HMAC `WHATSAPP_APP_SECRET`; 503 si no hay config |
| `POST /webhooks/telegram` | ACK inmediato (<200 ms) y reenvío con reintento a `N8N_TELEGRAM_URL` | cabecera `X-Telegram-Bot-Api-Secret-Token` |
| `POST /pdf/documento` | `{title, lines[], footer}` -> PDF A4 de texto (actas y cotizaciones NÚCLEO/Lumbre) | `Authorization: Bearer HUB_API_TOKEN` |
| `GET/OPTIONS /maps/traffic/{z}/{x}/{y}.png` | Proxy de tiles de tráfico TomTom con caché TTL 60 s y CORS; la API key no sale del servidor | allowlist `ALLOWED_ORIGINS` + 300 req/min por IP |
| `GET /status` | Estado agregado de `STATUS_TARGETS` (no expone URLs internas); 503 si alguno cae | pública, caché 30 s |

## Notas operativas
- **Horas gratuitas de Render (750 h/mes por workspace):** `nucleo-n8n` ya consume ~744 h/mes despierto 24/7. No agregar `render-hub` al ping cada 10 min de Cloudflare en meses completos si se mantiene en plan Free, para no agotar la bolsa compartida a mitad de mes; su arranque en frío es rápido al no tener dependencias.
- Texto del PDF en Latin-1 (WinAnsi): caracteres fuera de ese rango se reemplazan por `?`.
