// Text of a PDF as lines, with wide gaps kept so table columns stay apart
import { getDocumentProxy } from 'unpdf';
export async function pdfText(buf, max = 40) {
  const doc = await getDocumentProxy(new Uint8Array(buf)), out = [];
  for (let p = 1; p <= Math.min(max, doc.numPages); p++) {
    const c = await (await doc.getPage(p)).getTextContent(), rows = [];
    for (const it of c.items) { if (!it.str || !it.str.trim()) continue; const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10; let r = rows.find(r => Math.abs(r.y - y) < h * .45); if (!r) rows.push(r = { y, h, a: [] }); r.a.push({ x, w: it.width, s: it.str }); }
    rows.sort((a, b) => b.y - a.y); for (const r of rows) { r.a.sort((a, b) => a.x - b.x); let s = '', e = null; for (const i of r.a) { const g = e == null ? 0 : i.x - e; s += (e == null ? '' : g > r.h * 1.1 ? '    ' : g > r.h * .12 ? ' ' : '') + i.s; e = i.x + i.w; } out.push(s); } out.push('');
  }
  return { text: out.join('\n'), pages: doc.numPages, empty: out.join('').trim().length < 40 };
}
