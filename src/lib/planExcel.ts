import { bsToAdIso } from "./dates";
import type { UnitDraft } from "../hooks/usePlanning";

/** वार्षिक/एकाइ योजना Excel/CSV बाट आयात र नमुना टेम्प्लेट डाउनलोड */

export const UNIT_PLAN_COLUMNS = [
  "Unit No",
  "Unit Title",
  "Main Topics",
  "LH",
  "From Date (YYYY-MM-DD or BS YYYY/MM/DD)",
  "To Date (YYYY-MM-DD or BS YYYY/MM/DD)",
  "Teaching Methods",
  "Materials",
  "Assessment",
] as const;

const norm = (v: unknown): string => (v === undefined || v === null ? "" : String(v).trim());

/** मिति ISO (YYYY-MM-DD) मा रूपान्तरण (BS 2080+ भए स्वतः AD मा बदल्छ) */
function parseFlexibleDate(raw: string): string {
  const s = raw.trim().replace(/\./g, "-").replace(/\//g, "-");
  if (!s) return "";
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return "";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y >= 2050 && y <= 2100) {
    try {
      return bsToAdIso(y, mo, d);
    } catch {
      return "";
    }
  }
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export async function parseUnitPlanExcel(file: File, startUnitNo = 1): Promise<UnitDraft[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  const pickVal = (row: Record<string, unknown>, aliases: string[]): string => {
    const keys = Object.keys(row);
    for (const a of aliases) {
      const found = keys.find((k) => k.trim().toLowerCase() === a.toLowerCase() || k.trim().toLowerCase().includes(a.toLowerCase()));
      if (found) {
        const val = norm(row[found]);
        if (val !== "") return val;
      }
    }
    return "";
  };

  const out: UnitDraft[] = [];
  raw.forEach((r, idx) => {
    const title = pickVal(r, ["unit title", "unit name", "unit", "title"]);
    if (!title) return;
    const unitNoRaw = Number(pickVal(r, ["unit no", "sn", "s.n.", "no"]));
    const lhRaw = Number(pickVal(r, ["lh", "lecture hours", "hours"]));
    out.push({
      unitNo: Number.isFinite(unitNoRaw) && unitNoRaw > 0 ? unitNoRaw : startUnitNo + out.length,
      title,
      topics: pickVal(r, ["main topics", "topics", "content"]),
      plannedLh: Number.isFinite(lhRaw) && lhRaw >= 0 ? lhRaw : 0,
      startDate: parseFlexibleDate(pickVal(r, ["from date", "start date", "from", "start"])),
      endDate: parseFlexibleDate(pickVal(r, ["to date", "end date", "to", "end"])),
      methods: pickVal(r, ["teaching methods", "methods", "method"]),
      materials: pickVal(r, ["materials", "resources", "aids"]),
      assessment: pickVal(r, ["assessment", "evaluation"]),
    });
    void idx;
  });
  return out;
}

export async function downloadUnitPlanTemplate(): Promise<void> {
  const XLSX = await import("xlsx");
  const sample = [
    {
      "Unit No": 1,
      "Unit Title": "Introduction to Financial Accounting",
      "Main Topics": "Concept, objectives, accounting principles, GAAP, accounting equation",
      LH: 12,
      "From Date (YYYY-MM-DD or BS YYYY/MM/DD)": "2083/04/15",
      "To Date (YYYY-MM-DD or BS YYYY/MM/DD)": "2083/05/05",
      "Teaching Methods": "Lecture, discussion, problem solving",
      Materials: "Whiteboard, slides, textbook, handouts",
      Assessment: "Class test, assignment, Q&A",
    },
    {
      "Unit No": 2,
      "Unit Title": "Recording Financial Transactions",
      "Main Topics": "Journal entries, ledger posting, trial balance",
      LH: 18,
      "From Date (YYYY-MM-DD or BS YYYY/MM/DD)": "2083/05/06",
      "To Date (YYYY-MM-DD or BS YYYY/MM/DD)": "2083/06/02",
      "Teaching Methods": "Demonstration, group exercise",
      Materials: "Ledger sheets, projector, case problems",
      Assessment: "Unit quiz, numerical homework",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: [...UNIT_PLAN_COLUMNS] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "AnnualUnitPlan");
  XLSX.writeFile(wb, "annual-unit-plan-template.xlsx");
}
