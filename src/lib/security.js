import { createHmac, timingSafeEqual } from "node:crypto";

/** Comparacion en tiempo constante; false si longitudes distintas o vacios. */
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Verifica X-Hub-Signature-256 (formato "sha256=<hex>") sobre el cuerpo crudo. */
export function verifyMetaSignature(rawBody, header, appSecret) {
  if (!appSecret || typeof header !== "string") return false;
  const expected = "sha256=" + createHmac("sha256", appSecret).update(rawBody).digest("hex");
  return safeEqual(expected, header.trim().toLowerCase());
}

/** Valida "Authorization: Bearer <token>". */
export function verifyBearer(header, token) {
  if (!token || typeof header !== "string") return false;
  const m = /^Bearer (.+)$/.exec(header);
  return m ? safeEqual(m[1], token) : false;
}
