import * as XLSX from "xlsx";

/** Excel/CSV बाट विद्यार्थी पढ्ने र टेम्प्लेट बनाउने (v43 विस्तारित विवरण सहित) */

export const STUDENT_COLUMNS = [
  "First Name",
  "Middle Name",
  "Last Name",
  "Name",
  "Name (Nepali)",
  "Reg Date (BS)",
  "EMIS Code",
  "Gender",
  "DOB (BS)",
  "Blood Group",
  "Ethnicity",
  "Nationality",
  "Mobile",
  "House Phone",
  "Email (Student Only)",
  "Permanent Address",
  "Father Name",
  "Father Phone",
  "Mother Name",
  "Mother Phone",
  "Local Guardian Name",
  "Local Guardian Phone",
  "Local Guardian Relation",
  "Local Guardian Address",
  "Class",
  "Section",
  "Roll no",
  "Login requested (yes/no)",
] as const;

export interface ImportRow {
  line: number;
  name: string;
  firstName: string;
  middleName: string;
  lastName: string;
  nameNe: string;
  regDateBs: string;
  emisCode: string;
  gender: string;
  dobBs: string;
  bloodGroup: string;
  ethnicity: string;
  nationality: string;
  rollNo: string;
  address: string;
  phone: string;
  housePhone: string;
  email: string;
  fatherName: string;
  fatherPhone: string;
  motherName: string;
  motherPhone: string;
  localGuardianName: string;
  localGuardianPhone: string;
  localGuardianRelation: string;
  localGuardianAddress: string;
  guardianName: string;
  guardianPhone: string;
  className: string;
  sectionName: string;
  loginRequested: boolean;
}

const YES_WORDS = ["yes", "y", "1", "true"];
const norm = (v: unknown): string => (v === undefined || v === null ? "" : String(v).trim());

/** फाइलबाट पङ्क्तिहरू (नयाँ र पुरानो दुवै टेम्प्लेट समर्थित) */
export async function parseStudentFile(file: File): Promise<ImportRow[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  return raw.map((r, i) => {
    const get = (...keys: string[]) => {
      for (const key of keys) {
        const k = Object.keys(r).find((x) => x.trim().toLowerCase() === key.toLowerCase());
        if (k) {
          const val = norm(r[k]);
          if (val) return val;
        }
      }
      return "";
    };

    const firstName = get("First Name");
    const middleName = get("Middle Name");
    const lastName = get("Last Name");
    const combined = [firstName, middleName, lastName].filter(Boolean).join(" ");
    const name = combined || get("Name", "Full Name");
    const fatherName = get("Father Name");
    const fatherPhone = get("Father Phone");
    const motherName = get("Mother Name");
    const motherPhone = get("Mother Phone");
    const lgName = get("Local Guardian Name", "Guardian name");
    const lgPhone = get("Local Guardian Phone", "Guardian phone");
    const login = get("Login requested (yes/no)").toLowerCase();

    return {
      line: i + 2,
      name,
      firstName,
      middleName,
      lastName,
      nameNe: get("Name (Nepali)"),
      regDateBs: get("Reg Date (BS)"),
      emisCode: get("EMIS Code"),
      gender: get("Gender"),
      dobBs: get("DOB (BS)"),
      bloodGroup: get("Blood Group"),
      ethnicity: get("Ethnicity"),
      nationality: get("Nationality") || "Nepali",
      rollNo: get("Roll no", "Roll"),
      address: get("Permanent Address", "Address"),
      phone: get("Mobile", "Phone"),
      housePhone: get("House Phone"),
      email: get("Email (Student Only)", "Email"),
      fatherName,
      fatherPhone,
      motherName,
      motherPhone,
      localGuardianName: lgName,
      localGuardianPhone: lgPhone,
      localGuardianRelation: get("Local Guardian Relation"),
      localGuardianAddress: get("Local Guardian Address"),
      guardianName: lgName || fatherName || motherName,
      guardianPhone: lgPhone || fatherPhone || motherPhone,
      className: get("Class"),
      sectionName: get("Section"),
      loginRequested: YES_WORDS.includes(login),
    };
  });
}

/** अद्यावधिक Excel टेम्प्लेट (नमुना पङ्क्ति सहित) */
export function downloadStudentTemplate(): void {
  const sample = [
    {
      "First Name": "Ram",
      "Middle Name": "Bahadur",
      "Last Name": "Thapa",
      Name: "Ram Bahadur Thapa",
      "Name (Nepali)": "",
      "Reg Date (BS)": "2083-01-05",
      "EMIS Code": "",
      Gender: "Male",
      "DOB (BS)": "2062-04-12",
      "Blood Group": "O+",
      Ethnicity: "Janajati",
      Nationality: "Nepali",
      Mobile: "9800000000",
      "House Phone": "",
      "Email (Student Only)": "ram@example.com",
      "Permanent Address": "Beni-8, Myagdi",
      "Father Name": "Hari Thapa",
      "Father Phone": "9811111111",
      "Mother Name": "Sita Thapa",
      "Mother Phone": "9822222222",
      "Local Guardian Name": "Hari Thapa",
      "Local Guardian Phone": "9811111111",
      "Local Guardian Relation": "Father",
      "Local Guardian Address": "Beni-8, Myagdi",
      Class: "BBS I",
      Section: "A",
      "Roll no": "1",
      "Login requested (yes/no)": "no",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: [...STUDENT_COLUMNS] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  XLSX.writeFile(wb, "students-template-v43.xlsx");
}

export interface ExportStudentRow {
  code: string;
  name: string;
  roll: string;
  yearLabel: string;
  classLabel: string;
  sectionLabel: string;
  phone: string;
  email?: string;
  address: string;
  fatherName?: string;
  fatherPhone?: string;
  motherName?: string;
  motherPhone?: string;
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
    Mobile: r.phone,
    "Email (Student Only)": r.email ?? "",
    Address: r.address,
    "Father Name": r.fatherName ?? "",
    "Father Phone": r.fatherPhone ?? "",
    "Mother Name": r.motherName ?? "",
    "Mother Phone": r.motherPhone ?? "",
    "Local Guardian": r.guardianName,
    "Guardian Phone": r.guardianPhone,
    Status: r.active ? "Active" : "Inactive",
    "SQC representative": r.isSqcRep ? "yes" : "no",
    "Has login": r.hasLogin ? "yes" : "no",
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}
