import * as XLSX from "xlsx";

/** Excel/CSV बाट विद्यार्थी पढ्ने र टेम्प्लेट बनाउने */

export const STUDENT_COLUMNS = [
  "Name",
  "Roll no",
  "Address",
  "Phone",
  "Guardian name",
  "Guardian phone",
  "Class",
  "Section",
  "Login requested (yes/no)",
] as const;

export interface ImportRow {
  line: number;
  name: string;
  rollNo: string;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  className: string;
  sectionName: string;
  loginRequested: boolean;
}

/** "हो" जस्ता नेपाली शब्द i18n नियमले रोक्छ; यहाँ अंक/अङ्ग्रेजी मानहरू मात्र */
const YES_WORDS = ["yes", "y", "1", "true"];

const norm = (v: unknown): string => (v === undefined || v === null ? "" : String(v).trim());

/** फाइलबाट पङ्क्तिहरू (पहिलो पङ्क्ति हेडर) */
export async function parseStudentFile(file: File): Promise<ImportRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  return raw.map((r, i) => {
    const get = (key: string) => {
      const k = Object.keys(r).find((x) => x.trim().toLowerCase() === key.toLowerCase());
      return k ? norm(r[k]) : "";
    };
    const login = get("Login requested (yes/no)").toLowerCase();
    return {
      line: i + 2,
      name: get("Name"),
      rollNo: get("Roll no"),
      address: get("Address"),
      phone: get("Phone"),
      guardianName: get("Guardian name"),
      guardianPhone: get("Guardian phone"),
      className: get("Class"),
      sectionName: get("Section"),
      loginRequested: YES_WORDS.includes(login),
    };
  });
}

/** खाली टेम्प्लेट (नमुना पङ्क्ति सहित) */
export function downloadStudentTemplate(): void {
  const sample = [
    {
      Name: "Ram Bahadur Thapa",
      "Roll no": "1",
      Address: "Beni-8, Myagdi",
      Phone: "9800000000",
      "Guardian name": "Hari Thapa",
      "Guardian phone": "9811111111",
      Class: "BBS I",
      Section: "A",
      "Login requested (yes/no)": "no",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: [...STUDENT_COLUMNS] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  XLSX.writeFile(wb, "students-template.xlsx");
}

/** हालको फिल्टर अनुसारका विद्यार्थी Excel मा निकाल्ने */
export interface ExportStudentRow {
  code: string;
  name: string;
  roll: string;
  yearLabel: string;
  classLabel: string;
  sectionLabel: string;
  phone: string;
  address: string;
  guardianName: string;
  guardianPhone: string;
  active: boolean;
  isSqcRep: boolean;
  hasLogin: boolean;
}

export function exportStudents(rows: ExportStudentRow[], fileName: string): void {
  const data = rows.map((r) => ({
    "Student ID": r.code,
    Name: r.name,
    "Roll no": r.roll,
    "Academic year": r.yearLabel,
    Class: r.classLabel,
    Section: r.sectionLabel,
    Phone: r.phone,
    Address: r.address,
    "Guardian name": r.guardianName,
    "Guardian phone": r.guardianPhone,
    Status: r.active ? "Active" : "Inactive",
    "SQC representative": r.isSqcRep ? "yes" : "no",
    "Has login": r.hasLogin ? "yes" : "no",
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}
