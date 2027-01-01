
/** Excel/CSV बाट विद्यार्थी पढ्ने र टेम्प्लेट बनाउने (v53: क्याम्पसको १२-कलाम नमुना + पुरानो टेम्प्लेट समर्थित) */

export const STUDENT_COLUMNS = [
  "CodeNumber",
  "StudentName",
  "Gender",
  "DOBNepali",
  "DOBEnglish",
  "PermanentAddress",
  "MobileNumber",
  "EmailAddress",
  "FatherName",
  "FatherContactNumber",
  "MotherName",
  "LocalGuardianName",
] as const;

export interface ImportRow {
  line: number;
  codeNumber: string;
  name: string;
  firstName: string;
  middleName: string;
  lastName: string;
  nameNe: string;
  regDateBs: string;
  emisCode: string;
  gender: string;
  dobBs: string;
  dobAd: string;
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
const cleanSpaces = (v: string): string => v.replace(/\s+/g, " ").trim();

/** CodeNumber जस्तै "25-MBS2082/83" बाट रोल नं "25" निकाल्ने */
function extractRollFromCode(code: string): string {
  const m = code.match(/^(\d+)\s*[-/]/);
  return m ? m[1].replace(/^0+(?=\d)/, "") : "";
}

/** फाइलबाट पङ्क्तिहरू (नयाँ १२-कलाम र पुरानो दुवै टेम्प्लेट समर्थित; केवल StudentName अनिवार्य) */
export async function parseStudentFile(file: File): Promise<ImportRow[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  const out: ImportRow[] = [];

  raw.forEach((r, i) => {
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

    // पूरै खाली पङ्क्ति छोड्ने
    const hasAnyValue = Object.values(r).some((v) => norm(v) !== "");
    if (!hasAnyValue) return;

    const codeNumber = get("CodeNumber", "Code Number", "Student Code", "Student ID");
    const firstName = cleanSpaces(get("First Name"));
    const middleName = cleanSpaces(get("Middle Name"));
    const lastName = cleanSpaces(get("Last Name"));
    const combined = [firstName, middleName, lastName].filter(Boolean).join(" ");
    const name = cleanSpaces(get("StudentName", "Student Name", "Name", "Full Name") || combined);

    const fatherName = cleanSpaces(get("FatherName", "Father Name"));
    const fatherPhone = get("FatherContactNumber", "Father Contact Number", "Father Phone");
    const motherName = cleanSpaces(get("MotherName", "Mother Name"));
    const motherPhone = get("MotherContactNumber", "Mother Contact Number", "Mother Phone");
    const lgName = cleanSpaces(get("LocalGuardianName", "Local Guardian Name", "Guardian name"));
    const lgPhone = get("LocalGuardianPhone", "Local Guardian Phone", "Guardian phone");
    const login = get("Login requested (yes/no)").toLowerCase();
    const explicitRoll = get("Roll no", "Roll");
    const rollNo = explicitRoll || extractRollFromCode(codeNumber);

    out.push({
      line: i + 2,
      codeNumber,
      name,
      firstName,
      middleName,
      lastName,
      nameNe: get("Name (Nepali)"),
      regDateBs: get("Reg Date (BS)"),
      emisCode: get("EMIS Code"),
      gender: get("Gender"),
      dobBs: get("DOBNepali", "DOB Nepali", "DOB (BS)", "DOB BS"),
      dobAd: get("DOBEnglish", "DOB English", "DOB (AD)", "DOB AD"),
      bloodGroup: get("Blood Group"),
      ethnicity: get("Ethnicity"),
      nationality: get("Nationality") || "Nepali",
      rollNo,
      address: get("PermanentAddress", "Permanent Address", "Address"),
      phone: get("MobileNumber", "Mobile Number", "Mobile", "Phone"),
      housePhone: get("House Phone"),
      email: get("EmailAddress", "Email Address", "Email (Student Only)", "Email"),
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
    });
  });

  return out;
}

/** क्याम्पसको नमुना अनुसार १२-कलाम Excel टेम्प्लेट (केवल StudentName अनिवार्य) */
export async function downloadStudentTemplate(): Promise<void> {
  const XLSX = await import("xlsx");
  const sample = [
    {
      CodeNumber: "25-MBS2082/83",
      StudentName: "ALISHA SHRESTHA",
      Gender: "Female",
      DOBNepali: "2059/11/17",
      DOBEnglish: "2003-03-01",
      PermanentAddress: "Beni-8, Myagdi",
      MobileNumber: "9805253619",
      EmailAddress: "",
      FatherName: "RAJ KUMAR SHRESTHA",
      FatherContactNumber: "9847627124",
      MotherName: "SUMITRA SHRESTHA",
      LocalGuardianName: "RAJ KUMAR SHRESTHA",
    },
    {
      CodeNumber: "",
      StudentName: "RAM BAHADUR THAPA",
      Gender: "",
      DOBNepali: "",
      DOBEnglish: "",
      PermanentAddress: "",
      MobileNumber: "",
      EmailAddress: "",
      FatherName: "",
      FatherContactNumber: "",
      MotherName: "",
      LocalGuardianName: "",
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sample, { header: [...STUDENT_COLUMNS] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Students");
  XLSX.writeFile(wb, "students-template-v53.xlsx");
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

export async function exportStudents(rows: ExportStudentRow[], fileName: string): Promise<void> {
  const XLSX = await import("xlsx");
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
