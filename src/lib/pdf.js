// Generador PDF minimo (texto, Helvetica, A4) sin dependencias.
const PAGE_W = 595, PAGE_H = 842, MARGIN = 50, LEAD = 16, SIZE = 11;
const LINES_PER_PAGE = Math.floor((PAGE_H - 2 * MARGIN) / LEAD);
const COLS = 88;

function clean(s) {
  // WinAnsi ~ latin1: lo que excede 255 se reemplaza por "?"
  return [...String(s)].map((c) => (c.charCodeAt(0) < 256 && c >= " " ? c : c === "\t" ? " " : "?")).join("");
}
function esc(s) { return s.replace(/[\\()]/g, "\\$&"); }

function wrap(text) {
  const out = [];
  for (const raw of clean(text).split("\n")) {
    let line = raw;
    while (line.length > COLS) {
      let cut = line.lastIndexOf(" ", COLS);
      if (cut < 1) cut = COLS;
      out.push(line.slice(0, cut));
      line = line.slice(cut).trimStart();
    }
    out.push(line);
  }
  return out;
}

export function buildPdf({ title, lines = [], footer = "" }) {
  const body = [clean(title).toUpperCase(), "", ...lines.flatMap(wrap)];
  const pages = [];
  for (let i = 0; i < body.length; i += LINES_PER_PAGE) pages.push(body.slice(i, i + LINES_PER_PAGE));
  if (!pages.length) pages.push([]);
  const foot = clean(footer);

  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // Pages, se rellena abajo
  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const pageIds = [];
  pages.forEach((p, idx) => {
    let s = `BT /F1 ${SIZE} Tf ${MARGIN} ${PAGE_H - MARGIN} Td ${LEAD} TL\n`;
    for (const l of p) s += `(${esc(l)}) Tj T*\n`;
    s += "ET\n";
    if (foot || pages.length > 1) {
      s += `BT /F1 8 Tf ${MARGIN} 30 Td (${esc(`${foot} ${pages.length > 1 ? `- ${idx + 1}/${pages.length}` : ""}`.trim())}) Tj ET\n`;
    }
    const contentId = add(`<< /Length ${Buffer.byteLength(s, "latin1")} >>\nstream\n${s}endstream`);
    pageIds.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`));
  });
  objs[1] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
