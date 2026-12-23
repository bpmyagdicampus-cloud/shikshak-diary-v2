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
  /** Page orientation for print / MS Word / MS Excel */
  orientation?: "portrait" | "landscape";
  /** Optional pre-built rich HTML table/sections (used for merged headers & multi-table reports) */
  bodyHtml?: string;
}

export const escHtml = (v: string | number): string =>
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

function detectOrientation(t: ExportTable): "portrait" | "landscape" {
  if (t.orientation) return t.orientation;
  return t.headers.length >= 8 ? "landscape" : "portrait";
}

/** Print / MS Word HTML with uniform campus letterhead, Kokila font for Nepali, orientation, and 3-column signatures */
export function toHtml(t: ExportTable): string {
  const isNe = t.lang ? t.lang === "ne" : hasDevanagari(`${t.title} ${t.campus ?? ""} ${t.headers.join(" ")}`);
  const orient = detectOrientation(t);
  const fontFamily = isNe
    ? '"Kokila", "Noto Sans Devanagari", "Kalimati", serif'
    : '"Inter", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
  const baseFont = isNe ? "15pt" : "10.5pt";
  const tableFont = isNe ? "13pt" : "9.5pt";
  const pageSizeCss = orient === "landscape" ? "297mm 210mm" : "210mm 297mm";

  const contactParts = [t.campusPhone, t.campusEmail, t.campusWebsite].filter(Boolean).map((p) => escHtml(p as string));
  const meta = t.meta.map(([k, v]) => `<tr><td class="k">${escHtml(k)}</td><td>${escHtml(v)}</td></tr>`).join("");
  const head = t.headers.map((h) => `<th>${escHtml(h)}</th>`).join("");
  const body = t.rows
    .map((r) => `<tr>${r.map((c) => `<td${typeof c === "number" ? ' class="n"' : ""}>${escHtml(c)}</td>`).join("")}</tr>`)
    .join("");
  const sigs = t.signatures && t.signatures.length ? t.signatures : [];

  const mainContent = t.bodyHtml
    ? t.bodyHtml
    : `<table class="data-tbl" style="margin-top:8px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;

  return `<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="${isNe ? "ne" : "en"}">
<head>
<meta charset="utf-8">
<title>${escHtml(t.title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page Section1 { size: ${pageSizeCss}; mso-page-orientation: ${orient}; margin: 10mm 10mm 10mm 10mm; }
  div.Section1 { page: Section1; }
  body{font-family:${fontFamily};font-size:${baseFont};line-height:1.4;margin:14px;color:#0f172a;background:#fff}
  .letterhead{width:100%;border-collapse:collapse;border-bottom:2px solid #1e293b;margin-bottom:10px;padding-bottom:6px}
  .letterhead td{border:none;vertical-align:middle;padding:2px 4px}
  .campus{font-size:${isNe ? "20pt" : "15.5pt"};font-weight:bold;line-height:1.2;color:#0f172a}
  .campus-sub{font-size:${isNe ? "13pt" : "9.5pt"};margin-top:2px;color:#334155}
  h1{text-align:center;font-size:${isNe ? "16pt" : "12.5pt"};margin:8px 0 10px;text-decoration:underline;font-weight:bold;color:#0f172a}
  h3{font-size:${isNe ? "14.5pt" : "11pt"};margin:12px 0 5px;text-decoration:underline;font-weight:bold;color:#0f172a}
  table.data-tbl{width:100%;border-collapse:collapse;font-size:${tableFont};table-layout:auto}
  table.data-tbl th,table.data-tbl td{border:1px solid #334155;padding:4px 6px;vertical-align:middle}
  table.data-tbl th{background:#e0e7ff;font-weight:bold;text-align:left;color:#0f172a}
  table.data-tbl th.c,table.data-tbl td.c{text-align:center}
  table.data-tbl td.n{text-align:right}
  table.data-tbl tr.alt td{background:#f8fafc}
  table.data-tbl tr.holiday td{background:#fff1f2;color:#b91c1c;font-weight:bold}
  table.data-tbl tr.highlight td{background:#eef2ff;font-weight:bold}
  table.data-tbl tr.total td{background:#ecfdf5;font-weight:bold}
  .meta{width:100%;margin-bottom:8px;border-collapse:collapse}
  .meta td{border:none;padding:2px 4px;font-size:${tableFont}}
  .k{width:160px;font-weight:bold;color:#334155}
  .foot{margin-top:12px;font-size:${isNe ? "12pt" : "9pt"};color:#475569}
  thead{display:table-header-group}
  tr{page-break-inside:avoid}
  .sign{margin-top:36px;width:100%;border-collapse:collapse;border:none;page-break-inside:avoid}
  .sign td{border:none;text-align:center;padding-top:30px;width:${sigs.length ? Math.floor(100 / sigs.length) : 33}%;font-size:${tableFont}}
  .sign .line{border-top:1px solid #0f172a;padding-top:4px;margin:0 16px;font-weight:bold}
  @media print{
    @page{size:A4 ${orient};margin:9mm}
    body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  }
</style>
</head>
<body>
<div class="Section1">
${(t.campus || t.campusAddress || contactParts.length) ? `
<table class="letterhead">
  <tr>
    ${t.campusLogo ? `<td style="width:64px;text-align:center"><img src="${escHtml(t.campusLogo)}" width="54" height="54" alt="" /></td>` : ""}
    <td style="text-align:center">
      ${t.campus ? `<div class="campus">${escHtml(t.campus)}</div>` : ""}
      ${t.campusAddress ? `<div class="campus-sub">${escHtml(t.campusAddress)}</div>` : ""}
      ${contactParts.length ? `<div class="campus-sub">${contactParts.join("  |  ")}</div>` : ""}
    </td>
    ${t.campusLogo ? `<td style="width:64px"></td>` : ""}
  </tr>
</table>` : ""}
<h1>${escHtml(t.title)}</h1>
${meta ? `<table class="meta">${meta}</table>` : ""}
${mainContent}
${t.footer ? `<div class="foot">${escHtml(t.footer)}</div>` : ""}
${sigs.length ? `<table class="sign"><tr>${sigs.map((g) => `<td><div class="line">${escHtml(g.name || "\u00a0")}</div><div>${escHtml(g.role)}</div></td>`).join("")}</tr></table>` : ""}
</div>
</body></html>`;
}

/** Formatted Editable MS Excel (.xls) HTML/XML preserving borders, merges, headers, Kokila font, and holiday red rows */
function toExcelHtml(t: ExportTable): string {
  const isNe = t.lang ? t.lang === "ne" : hasDevanagari(`${t.title} ${t.campus ?? ""} ${t.headers.join(" ")}`);
  const orient = detectOrientation(t);
  const fontFamily = isNe ? "Kokila, Noto Sans Devanagari, serif" : "Calibri, Segoe UI, Arial, sans-serif";
  const fontSize = isNe ? "13pt" : "10pt";
  const colSpanAll = Math.max(2, t.headers.length);
  const contact = [t.campusPhone, t.campusEmail, t.campusWebsite].filter(Boolean).join(" | ");

  const headerRows = [
    t.campus ? `<tr><td colspan="${colSpanAll}" style="text-align:center;font-size:${isNe ? "18pt" : "14pt"};font-weight:bold;border:none">${escHtml(t.campus)}</td></tr>` : "",
    t.campusAddress ? `<tr><td colspan="${colSpanAll}" style="text-align:center;font-size:${isNe ? "13pt" : "10pt"};border:none">${escHtml(t.campusAddress)}</td></tr>` : "",
    contact ? `<tr><td colspan="${colSpanAll}" style="text-align:center;font-size:${isNe ? "12pt" : "9.5pt"};color:#334155;border:none">${escHtml(contact)}</td></tr>` : "",
    `<tr><td colspan="${colSpanAll}" style="text-align:center;font-size:${isNe ? "15pt" : "12pt"};font-weight:bold;text-decoration:underline;border:none;padding:6px 0">${escHtml(t.title)}</td></tr>`,
    ...t.meta.map(
      ([k, v]) => `<tr><td style="font-weight:bold;border:none">${escHtml(k)}</td><td colspan="${colSpanAll - 1}" style="border:none">${escHtml(v)}</td></tr>`,
    ),
    `<tr><td colspan="${colSpanAll}" style="border:none;height:6px"></td></tr>`,
  ].filter(Boolean).join("");

  const tableBlock = t.bodyHtml
    ? t.bodyHtml
    : `<table><thead><tr>${t.headers.map((h) => `<th style="background:#e0e7ff;font-weight:bold;border:1px solid #334155;padding:4px 6px">${escHtml(h)}</th>`).join("")}</tr></thead><tbody>${t.rows
        .map((r, idx) => `<tr>${r.map((c) => `<td style="border:1px solid #334155;padding:4px 6px;background:${idx % 2 === 1 ? "#f8fafc" : "#ffffff"};${typeof c === "number" ? "text-align:right;" : ""}">${escHtml(safeCell(c))}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>`;

  const sigs = t.signatures && t.signatures.length ? t.signatures : [];
  const sigBlock = sigs.length
    ? `<br/><table><tr>${sigs.map((g) => `<td colspan="${Math.max(1, Math.floor(colSpanAll / sigs.length))}" style="text-align:center;border:none;padding-top:24px;font-weight:bold">${escHtml(g.name || "________________")}<br/><span style="font-weight:normal">${escHtml(g.role)}</span></td>`).join("")}</tr></table>`
    : "";

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<!--[if gte mso 9]><xml>
<x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
<x:Name>Report</x:Name>
<x:WorksheetOptions>
  <x:DisplayGridlines/>
  <x:PageSetup><x:Layout x:Orientation="${orient === "landscape" ? "Landscape" : "Portrait"}"/></x:PageSetup>
</x:WorksheetOptions>
</x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook>
</xml><![endif]-->
<style>
  body,table,th,td{font-family:${fontFamily};font-size:${fontSize};color:#0f172a}
  table{border-collapse:collapse}
  table.data-tbl th,table.data-tbl td{border:1px solid #334155;padding:4px 6px;vertical-align:middle}
  table.data-tbl th{background:#e0e7ff;font-weight:bold;text-align:center}
  table.data-tbl td.c,table.data-tbl th.c{text-align:center}
  table.data-tbl td.n{text-align:right}
  table.data-tbl tr.alt td{background:#f8fafc}
  table.data-tbl tr.holiday td{background:#fff1f2;color:#b91c1c;font-weight:bold}
  table.data-tbl tr.highlight td{background:#eef2ff;font-weight:bold}
  table.data-tbl tr.total td{background:#ecfdf5;font-weight:bold}
</style>
</head>
<body>
<table>${headerRows}</table>
${tableBlock}
${t.footer ? `<p style="font-size:10pt;color:#475569">${escHtml(t.footer)}</p>` : ""}
${sigBlock}
</body></html>`;
}

export const printTable = (t: ExportTable): void => printOrPdf(t);

export function printOrPdf(t: ExportTable): void {
  const blob = new Blob([toHtml(t)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, "_blank", "noopener,noreferrer,width=1020,height=760");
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
  const blob = new Blob(["\ufeff", toHtml(t)], { type: "application/msword;charset=utf-8" });
  download(blob, `${filename}.doc`);
}

export function downloadExcel(t: ExportTable, filename: string): void {
  const blob = new Blob(["\ufeff", toExcelHtml(t)], { type: "application/vnd.ms-excel;charset=utf-8" });
  download(blob, `${filename}.xls`);
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Legacy helper kept for compatibility; UI uses MS Word & Formatted Excel */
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
