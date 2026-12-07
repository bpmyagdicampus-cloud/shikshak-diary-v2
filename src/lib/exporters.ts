import * as XLSX from "xlsx";

/** एउटै प्रतिवेदन तालिकालाई print, PDF, Word, र Excel मा निकाल्ने */

export interface ExportTable {
  title: string;
  /** शीर्ष विवरण: [लेबल, मान] जोडीहरू (जस्तै: विभाग, शैक्षिक वर्ष) */
  meta: [string, string][];
  headers: string[];
  rows: (string | number)[][];
  /** तलको टिप्पणी / हस्ताक्षर */
  footer?: string;
  /** क्याम्पसको नाम (शीर्षकमा देखिने) */
  campus?: string;
  /** तलका हस्ताक्षर: भूमिका र नाम (जस्तै: तयार गर्ने, सदर गर्ने, प्रमाणित गर्ने) */
  signatures?: { role: string; name: string }[];
}

const esc = (v: string | number): string =>
  String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Print/Word को लागि HTML (पुरानो फर्म्याट जस्तै: शीर्ष, विवरण, तालिका, तल) */
export function toHtml(t: ExportTable): string {
  const meta = t.meta.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`).join("");
  const head = t.headers.map((h) => `<th>${esc(h)}</th>`).join("");
  const body = t.rows
    .map((r) => `<tr>${r.map((c) => `<td${typeof c === "number" ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`)
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t.title)}</title>
<style>
  body{font-family:"Times New Roman",serif;margin:24px;color:#000}
  .campus{text-align:center;font-size:18px;font-weight:bold}
  h1{text-align:center;font-size:16px;margin:8px 0 12px;text-decoration:underline}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #000;padding:4px 6px;vertical-align:top}
  th{background:#e8edf5}
  td.n{text-align:right}
  .meta td{border:none;padding:2px 4px}
  .k{width:160px;font-weight:bold}
  .foot{margin-top:24px;font-size:12px}
  /* छाप्दा: हरेक पानामा हेडर दोहोरिन्छ, पङ्क्ति पानाबाट बाहिर काटिँदैन */
  thead{display:table-header-group}
  tr{page-break-inside:avoid}
  .sign{margin-top:36px;width:100%;border:none;page-break-inside:avoid}
  .sign td{border:none;text-align:center;padding-top:40px;width:33%;font-size:12px}
  .sign .line{border-top:1px solid #000;padding-top:4px;margin:0 12px}
  @media print{body{margin:12mm}@page{size:A4;margin:12mm}}
</style></head><body>
${t.campus ? `<div class="campus">${esc(t.campus)}</div>` : ""}
<h1>${esc(t.title)}</h1>
<table class="meta">${meta}</table>
<table style="margin-top:10px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
${t.footer ? `<div class="foot">${esc(t.footer)}</div>` : ""}
${t.signatures && t.signatures.length ? `<table class="sign"><tr>${t.signatures.map((g) => `<td><div class="line">${esc(g.name || " ")}</div><div>${esc(g.role)}</div></td>`).join("")}</tr></table>` : ""}
</body></html>`;
}

/** सबै मेनुको छाप्ने सामान्य रूप: printOrPdf नै प्रयोग गर्नुहोस् */
export const printTable = (t: ExportTable): void => printOrPdf(t);

/** Print / PDF: नयाँ window खोलेर print dialog (PDF मा Save as PDF छान्नुहोस्) */
export function printOrPdf(t: ExportTable): void {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return;
  w.document.open();
  w.document.write(toHtml(t));
  w.document.close();
  w.focus();
  w.print();
}

/** Word: HTML ढाँचा .doc फाइल (Microsoft Word ले खोल्छ) */
export function downloadWord(t: ExportTable, filename: string): void {
  const blob = new Blob(["\ufeff", toHtml(t)], { type: "application/msword" });
  download(blob, `${filename}.doc`);
}

/** Excel: पहिलो पानामा विवरण र तालिका */
export function downloadExcel(t: ExportTable, filename: string): void {
  const aoa: (string | number)[][] = [];
  if (t.campus) aoa.push([t.campus]);
  aoa.push([t.title]);
  t.meta.forEach(([k, v]) => aoa.push([k, v]));
  aoa.push([]);
  aoa.push(t.headers);
  t.rows.forEach((r) => aoa.push(r));
  if (t.footer) {
    aoa.push([]);
    aoa.push([t.footer]);
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** CSV: Excel मा सिधै खुल्ने (BOM सहित, UTF-8) */
export function downloadCsv(t: ExportTable, filename: string): void {
  const esc = (v: string | number): string => {
    const str = String(v);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines: string[] = [];
  if (t.campus) lines.push(esc(t.campus));
  lines.push(esc(t.title));
  t.meta.forEach(([k, v]) => lines.push(`${esc(k)},${esc(v)}`));
  lines.push("");
  lines.push(t.headers.map(esc).join(","));
  t.rows.forEach((r) => lines.push(r.map(esc).join(",")));
  const blob = new Blob(["\ufeff", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  download(blob, `${filename}.csv`);
}
