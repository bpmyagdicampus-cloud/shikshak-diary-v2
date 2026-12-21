import * as XLSX from "xlsx";

export interface ExportTable {
  title: string;
  /** Header meta pairs: [label, value] */
  meta: [string, string][];
  headers: string[];
  rows: (string | number)[][];
  footer?: string;
  campus?: string;
  campusAddress?: string;
  campusPhone?: string;
  campusEmail?: string;
  campusWebsite?: string;
  campusLogo?: string;
  signatures?: { role: string; name: string }[];
  lang?: "ne" | "en";
}

const esc = (v: string | number): string =>
  String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** Spreadsheet formula injection guard */
const safeCell = (v: string | number): string | number => {
  if (typeof v === "number") return v;
  const s = String(v);
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
};

const hasDevanagari = (text: string): boolean => /[\u0900-\u097F]/.test(text);

/** Print/Word HTML with uniform campus letterhead, Kokila font for Nepali, and 3-column signature block */
export function toHtml(t: ExportTable): string {
  const isNe = t.lang ? t.lang === "ne" : hasDevanagari(`${t.title} ${t.campus ?? ""} ${t.headers.join(" ")}`);
  const fontFamily = isNe
    ? '"Kokila", "Noto Sans Devanagari", "Kalimati", serif'
    : '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  const baseFont = isNe ? "13.5pt" : "10.5pt";
  const tableFont = isNe ? "12pt" : "9.5pt";

  const contactParts = [t.campusPhone, t.campusEmail, t.campusWebsite].filter(Boolean).map((p) => esc(p as string));
  const meta = t.meta.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`).join("");
  const head = t.headers.map((h) => `<th>${esc(h)}</th>`).join("");
  const body = t.rows
    .map((r) => `<tr>${r.map((c) => `<td${typeof c === "number" ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`)
    .join("");
  const sigs = t.signatures && t.signatures.length
    ? t.signatures
    : [];

  return `<!doctype html><html lang="${isNe ? "ne" : "en"}"><head><meta charset="utf-8"><title>${esc(t.title)}</title>
<style>
  body{font-family:${fontFamily};font-size:${baseFont};line-height:1.45;margin:20px;color:#000}
  .letterhead{display:flex;align-items:center;justify-content:center;gap:14px;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px;text-align:center}
  .letterhead img{width:56px;height:56px;object-fit:contain}
  .campus{font-size:${isNe ? "19pt" : "15pt"};font-weight:bold;line-height:1.2}
  .campus-sub{font-size:${isNe ? "12pt" : "9.5pt"};margin-top:2px;color:#222}
  h1{text-align:center;font-size:${isNe ? "15.5pt" : "12.5pt"};margin:10px 0 12px;text-decoration:underline;font-weight:bold}
  table{width:100%;border-collapse:collapse;font-size:${tableFont}}
  th,td{border:1px solid #000;padding:4px 6px;vertical-align:top}
  th{background:#f1f5f9;font-weight:bold;text-align:left}
  td.n{text-align:right}
  .meta{margin-bottom:8px}
  .meta td{border:none;padding:2px 4px;font-size:${tableFont}}
  .k{width:170px;font-weight:bold}
  .foot{margin-top:18px;font-size:${tableFont}}
  thead{display:table-header-group}
  tr{page-break-inside:avoid}
  .sign{margin-top:42px;width:100%;border:none;page-break-inside:avoid}
  .sign td{border:none;text-align:center;padding-top:34px;width:${sigs.length ? Math.floor(100 / sigs.length) : 33}%;font-size:${tableFont}}
  .sign .line{border-top:1px solid #000;padding-top:4px;margin:0 14px;font-weight:bold}
  @media print{body{margin:12mm}@page{size:A4;margin:12mm}}
</style></head><body>
${(t.campus || t.campusAddress || contactParts.length) ? `
<div class="letterhead">
  ${t.campusLogo ? `<img src="${esc(t.campusLogo)}" alt="" />` : ""}
  <div>
    ${t.campus ? `<div class="campus">${esc(t.campus)}</div>` : ""}
    ${t.campusAddress ? `<div class="campus-sub">${esc(t.campusAddress)}</div>` : ""}
    ${contactParts.length ? `<div class="campus-sub">${contactParts.join("  |  ")}</div>` : ""}
  </div>
</div>` : ""}
<h1>${esc(t.title)}</h1>
${meta ? `<table class="meta">${meta}</table>` : ""}
<table style="margin-top:8px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
${t.footer ? `<div class="foot">${esc(t.footer)}</div>` : ""}
${sigs.length ? `<table class="sign"><tr>${sigs.map((g) => `<td><div class="line">${esc(g.name || "\u00a0")}</div><div>${esc(g.role)}</div></td>`).join("")}</tr></table>` : ""}
</body></html>`;
}

export const printTable = (t: ExportTable): void => printOrPdf(t);

export function printOrPdf(t: ExportTable): void {
  const blob = new Blob([toHtml(t)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank", "noopener,noreferrer,width=900,height=700");
  if (!w) {
    URL.revokeObjectURL(url);
    return;
  }
  w.addEventListener("load", () => {
    w.focus();
    w.print();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }, { once: true });
}

export function downloadWord(t: ExportTable, filename: string): void {
  const blob = new Blob(["\ufeff", toHtml(t)], { type: "application/msword" });
  download(blob, `${filename}.doc`);
}

export function downloadExcel(t: ExportTable, filename: string): void {
  const aoa: (string | number)[][] = [];
  if (t.campus) aoa.push([safeCell(t.campus)]);
  if (t.campusAddress) aoa.push([safeCell(t.campusAddress)]);
  const contact = [t.campusPhone, t.campusEmail, t.campusWebsite].filter(Boolean).join(" | ");
  if (contact) aoa.push([safeCell(contact)]);
  aoa.push([safeCell(t.title)]);
  t.meta.forEach(([k, v]) => aoa.push([safeCell(k), safeCell(v)]));
  aoa.push([]);
  aoa.push(t.headers.map(safeCell));
  t.rows.forEach((r) => aoa.push(r.map(safeCell)));
  if (t.footer) {
    aoa.push([]);
    aoa.push([safeCell(t.footer)]);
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

export function downloadCsv(t: ExportTable, filename: string): void {
  const escCsv = (v: string | number): string => {
    const str = String(safeCell(v));
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines: string[] = [];
  if (t.campus) lines.push(escCsv(t.campus));
  if (t.campusAddress) lines.push(escCsv(t.campusAddress));
  lines.push(escCsv(t.title));
  t.meta.forEach(([k, v]) => lines.push(`${escCsv(k)},${escCsv(v)}`));
  lines.push("");
  lines.push(t.headers.map(escCsv).join(","));
  t.rows.forEach((r) => lines.push(r.map(escCsv).join(",")));
  const blob = new Blob(["\ufeff", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  download(blob, `${filename}.csv`);
}
