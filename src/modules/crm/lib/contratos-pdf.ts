import type { Documento } from "./contratos";
import { ANJOHOST } from "./contratos";

const GRAF: [number, number, number] = [35, 31, 32];
const LARANJA: [number, number, number] = [255, 144, 0];
const CINZA: [number, number, number] = [110, 105, 106];

async function toPng(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext("2d")!.drawImage(img, 0, 0);
  return { data: c.toDataURL("image/png"), ratio: img.naturalHeight / img.naturalWidth };
}

export async function gerarPdf(doc: Documento, logoSrc: string, assinaturaSrc?: string): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210, H = 297, M = 20, CW = W - 2 * M, BOTTOM = H - 22;
  const logo = await toPng(logoSrc).catch(() => null);
  const assinatura = assinaturaSrc ? await toPng(assinaturaSrc).catch(() => null) : null;
  let y = 0;

  const header = () => {
    if (logo) pdf.addImage(logo.data, "PNG", M, 12, 30, 30 * logo.ratio);
    pdf.setFont("helvetica", "bold"); pdf.setFontSize(13); pdf.setTextColor(...GRAF);
    const tl = pdf.splitTextToSize(doc.titulo, 110);
    pdf.text(tl, W - M, 17, { align: "right" });
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(9.5); pdf.setTextColor(...LARANJA);
    pdf.text(doc.subtitulo, W - M, 17 + tl.length * 5.5, { align: "right" });
    pdf.setDrawColor(...LARANJA); pdf.setLineWidth(0.6);
    y = Math.max(32, 21 + tl.length * 5.5);
    pdf.line(M, y, W - M, y);
    y += 8;
  };
  const newPage = () => { pdf.addPage(); header(); };
  const ensure = (h: number) => { if (y + h > BOTTOM) newPage(); };

  type Tok = { w: string; b: boolean };
  const tokens = (t: string): Tok[][] =>
    t.split("\n").map((line) => {
      const out: Tok[] = [];
      line.split("**").forEach((seg, i) => seg.split(/\s+/).filter(Boolean).forEach((w) => out.push({ w, b: i % 2 === 1 })));
      return out;
    });

  const rich = (t: string, x: number, width: number, size = 9.5, lh = 4.6, color = GRAF) => {
    pdf.setFontSize(size); pdf.setTextColor(...color);
    for (const line of tokens(t)) {
      const rows: Tok[][] = [[]];
      let cur = 0;
      for (const tok of line) {
        pdf.setFont("helvetica", tok.b ? "bold" : "normal");
        const tw = pdf.getTextWidth(tok.w), sp = pdf.getTextWidth(" ");
        if (cur > 0 && cur + sp + tw > width) { rows.push([]); cur = 0; }
        cur += (cur > 0 ? sp : 0) + tw;
        rows[rows.length - 1]!.push(tok);
      }
      for (const row of rows) {
        ensure(lh);
        pdf.setFontSize(size); pdf.setTextColor(...color);
        let cx = x;
        for (const tok of row) {
          pdf.setFont("helvetica", tok.b ? "bold" : "normal");
          pdf.text(tok.w, cx, y);
          cx += pdf.getTextWidth(tok.w) + pdf.getTextWidth(" ");
        }
        y += lh;
      }
    }
  };
  const measure = (t: string, width: number, size = 9.5, lh = 4.6) => {
    pdf.setFontSize(size); pdf.setFont("helvetica", "normal");
    return t.split("\n").reduce((a, l) => a + pdf.splitTextToSize(l.replace(/\*\*/g, ""), width).length, 0) * lh;
  };

  header();
  for (const b of doc.blocos) {
    if (b.k === "sec") {
      ensure(16); y += 3;
      pdf.setFillColor(...LARANJA); pdf.roundedRect(M, y - 4.5, 7, 6.5, 1, 1, "F");
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(10); pdf.setTextColor(255, 255, 255);
      pdf.text(String(b.n), M + 3.5, y, { align: "center" });
      pdf.setTextColor(...GRAF); pdf.setFontSize(10.5);
      pdf.text(b.t, M + 10, y);
      y += 7;
    } else if (b.k === "p") {
      rich(b.t, b.indent ? M + 3 : M, b.indent ? CW - 3 : CW);
      y += 2;
    } else if (b.k === "box") {
      const h = measure(b.t, CW - 8) + 5;
      ensure(h);
      pdf.setFillColor(255, 244, 228); pdf.rect(M, y - 4, CW, h, "F");
      pdf.setFillColor(...LARANJA); pdf.rect(M, y - 4, 1.2, h, "F");
      y += 0.5;
      rich(b.t, M + 4, CW - 8);
      y += 3;
    } else if (b.k === "kv") {
      for (const [k, val] of b.rows) {
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(9.5);
        const lw = 34;
        ensure(5);
        pdf.setTextColor(...GRAF); pdf.text(`${k}:`, M, y);
        rich(val, M + lw, CW - lw);
        y += 0.8;
      }
      y += 2;
    } else if (b.k === "stats") {
      ensure(24);
      const cw = CW / 3;
      b.items.forEach(([big, small], i) => {
        const x = M + i * cw;
        pdf.setFillColor(i === 0 ? LARANJA[0] : 246, i === 0 ? LARANJA[1] : 244, i === 0 ? LARANJA[2] : 243);
        pdf.roundedRect(x + 1, y - 4, cw - 2, 20, 2, 2, "F");
        pdf.setTextColor(...(i === 0 ? ([255, 255, 255] as [number, number, number]) : GRAF));
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(16);
        pdf.text(big, x + cw / 2, y + 4, { align: "center" });
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5);
        pdf.text(pdf.splitTextToSize(small, cw - 8), x + cw / 2, y + 9, { align: "center" });
      });
      y += 22;
    } else if (b.k === "date") {
      ensure(56); y += 6;
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(10); pdf.setTextColor(...GRAF);
      pdf.text(b.t, W / 2, y, { align: "center" });
      y += 30;
    } else if (b.k === "sign") {
      ensure(22);
      const cols: [number, [string, string]][] = [[M + CW / 4, b.left], [M + (3 * CW) / 4, b.right]];
      if (assinatura) {
        const sw = 34, sh = sw * assinatura.ratio;
        pdf.addImage(assinatura.data, "PNG", cols[1]![0] - sw / 2, y + 1.5 - sh, sw, sh);
      }
      for (const [cx, [a, s]] of cols) {
        pdf.setDrawColor(...GRAF); pdf.setLineWidth(0.3); pdf.line(cx - 38, y, cx + 38, y);
        pdf.setFont("helvetica", "bold"); pdf.setFontSize(9); pdf.setTextColor(...GRAF);
        pdf.text(pdf.splitTextToSize(a, 80), cx, y + 5, { align: "center" });
        pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...CINZA);
        pdf.text(pdf.splitTextToSize(s, 80), cx, y + 9.5, { align: "center" });
      }
      y += 16;
    }
  }

  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(220, 216, 214); pdf.setLineWidth(0.2); pdf.line(M, H - 14, W - M, H - 14);
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(7.5); pdf.setTextColor(...CINZA);
    pdf.text(ANJOHOST.rodape, W / 2, H - 9, { align: "center" });
    pdf.text(String(i), W - M, H - 9, { align: "right" });
  }
  return pdf.output("blob");
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nome;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
