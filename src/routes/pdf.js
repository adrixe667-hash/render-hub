import { buildPdf } from "../lib/pdf.js";
import { verifyBearer } from "../lib/security.js";

const MAX_LINES = 500, MAX_LINE_LEN = 400;

export async function handlePdf(cfg, req, res, url, readBody, send) {
  if (url.pathname !== "/pdf/documento") return send(res, 404, { error: "no_encontrado" });
  if (req.method !== "POST") return send(res, 405, { error: "metodo" });
  if (!cfg.apiToken) return send(res, 503, { error: "no_configurado" });
  if (!verifyBearer(req.headers.authorization, cfg.apiToken)) return send(res, 401, { error: "no_autorizado" });
  let data;
  try { data = JSON.parse((await readBody(req)).toString("utf8")); }
  catch { return send(res, 400, { error: "json_invalido" }); }
  const { title, lines, footer } = data || {};
  if (typeof title !== "string" || !title || title.length > 200 ||
      !Array.isArray(lines) || lines.length > MAX_LINES ||
      lines.some((l) => typeof l !== "string" || l.length > MAX_LINE_LEN) ||
      (footer !== undefined && (typeof footer !== "string" || footer.length > 200))) {
    return send(res, 422, { error: "datos_invalidos" });
  }
  return send(res, 200, buildPdf({ title, lines, footer }), "application/pdf");
}
