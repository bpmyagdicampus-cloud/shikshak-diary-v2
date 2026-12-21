import NepaliDate from "nepali-date-converter";

/**
 * मिति सधैँ AD (ISO "YYYY-MM-DD") मा भण्डारण हुन्छ।
 * प्रदर्शन BS वा AD मा प्रयोगकर्ताको सेटिङ अनुसार हुन्छ।
 */

export const isoFromDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** BS (Y, M 1–12, D) → AD ISO string */
export function bsToAdIso(y: number, m: number, d: number): string {
  const js = new NepaliDate(y, m - 1, d).toJsDate();
  return isoFromDate(js);
}

/** AD ISO string → BS "YYYY-MM-DD" */
export function adIsoToBs(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const n = new NepaliDate(new Date(y, m - 1, d));
  return `${n.getYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

/** प्रयोगकर्ताको पसन्द अनुसार देखाउने */
/** सबै मितिको एउटै ढाँचा: yyyy/mm/dd (BS वा AD, प्रयोगकर्ताको छनोट अनुसार) */
export function displayDate(iso: string, pref: "bs" | "ad"): string {
  if (!iso) return "";
  const full = pref === "bs" ? adIsoToBs(iso) : iso;
  const [y, m, d] = full.split("-");
  return `${y}/${m}/${d}`;
}

/** शैक्षिक वर्षको नाम: श्रावण (महिना 4) देखि सुरु हुने BS वर्ष */
export function academicYearName(bsYear: number): string {
  return `${bsYear}/${String((bsYear + 1) % 100).padStart(2, "0")}`;
}

/** Convert ASCII digits 0-9 into Devanagari digits for Nepali UI display */
export function toNepaliDigits(val: string | number): string {
  return String(val).replace(/[0-9]/g, (d) => String.fromCharCode(0x0966 + Number(d)));
}

/** Display date with Nepali digits when pref=bs & lang=ne; English digits for AD */
export function formatDateByLang(iso: string, pref: "bs" | "ad", lang: "ne" | "en"): string {
  const s = displayDate(iso, pref);
  return pref === "bs" && lang === "ne" ? toNepaliDigits(s) : s;
}

const BS_MONTHS_EN = ["Baisakh", "Jestha", "Ashad", "Shrawan", "Bhadra", "Ashwin", "Kartik", "Mangsir", "Paush", "Magh", "Falgun", "Chaitra"];
const BS_MONTHS_NE = ["\u092c\u0948\u0936\u093e\u0916", "\u091c\u0947\u0920", "\u0905\u0938\u093e\u0930", "\u0938\u093e\u0909\u0928", "\u092d\u0926\u094c", "\u0905\u0938\u094b\u091c", "\u0915\u093e\u0930\u094d\u0924\u093f\u0915", "\u092e\u0902\u0938\u093f\u0930", "\u092a\u094c\u0937", "\u092e\u093e\u0918", "\u092b\u093e\u0917\u0941\u0928", "\u091a\u0948\u0924"];
const AD_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** आकास बक्सका लागि BS मिति: "पौष ६, २०८३" वा "Paush 6, 2083" */
export function formatSkyBsDate(iso: string, lang: "ne" | "en"): string {
  if (!iso) return "";
  const [y, m, d] = adIsoToBs(iso).split("-").map(Number);
  if (lang === "ne") {
    return `${BS_MONTHS_NE[m - 1] ?? ""} ${toNepaliDigits(d)}, ${toNepaliDigits(y)}`;
  }
  return `${BS_MONTHS_EN[m - 1] ?? ""} ${d}, ${y}`;
}

/** आकास बक्सका लागि AD मिति: "Dec.21, 2026" */
export function formatSkyAdDate(iso: string): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return `${AD_MONTHS_SHORT[m - 1] ?? ""}.${d}, ${y}`;
}
