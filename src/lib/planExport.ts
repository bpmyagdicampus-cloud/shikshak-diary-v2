import type { ExportTable } from "./exporters";
import type { UnitDraft, LessonDraft, PlanStatus, UnitRow, LessonRow } from "../hooks/usePlanning";
import { displayDate } from "./dates";

/** योजना निर्यात (print/PDF/Word/Excel) को तालिका बनाउने: UI बाट स्वतन्त्र */

interface Ctx {
  tx: (ne: string, en: string) => string;
  statusLabel: (s: PlanStatus) => string;
  campusName: string;
  csLabel: string;
  yearName: string | null;
  datePref: "bs" | "ad";
}

export function unitExport(d: UnitDraft, status: PlanStatus, c: Ctx): ExportTable {
  const { tx } = c;
  return {
    title: tx("एकाइ योजना", "Unit plan"),
    campus: c.campusName,
    meta: [
      [tx("कक्षा-विषय", "Class-subject"), c.csLabel],
      [tx("शैक्षिक वर्ष", "Academic year"), c.yearName ?? "—"],
      [tx("एकाइ नं", "Unit no."), String(d.unitNo)],
      [tx("एकाइको नाम", "Unit name"), d.title],
      [tx("योजना LH", "Planned LH"), String(d.plannedLh)],
      [tx("सुरु मिति", "From"), d.startDate ? displayDate(d.startDate, c.datePref) : "—"],
      [tx("अन्त्य मिति", "To"), d.endDate ? displayDate(d.endDate, c.datePref) : "—"],
      [tx("स्थिति", "Status"), c.statusLabel(status)],
    ],
    headers: [tx("विषय", "Item"), tx("विवरण", "Details")],
    rows: [
      [tx("मुख्य विषयवस्तु", "Main topics"), d.topics || "—"],
      [tx("शिक्षण विधि", "Teaching methods"), d.methods || "—"],
      [tx("सामग्री", "Materials"), d.materials || "—"],
      [tx("मूल्याङ्कन", "Assessment"), d.assessment || "—"],
    ],
    footer: tx("हस्ताक्षर: शिक्षक ____________   विभाग प्रमुख ____________", "Signature: Teacher ____________   Department head ____________"),
  };
}

export function lessonExport(d: LessonDraft, status: PlanStatus, steps: string[], c: Ctx): ExportTable {
  const { tx } = c;
  return {
    title: tx("दैनिक पाठ योजना", "Daily lesson plan"),
    campus: c.campusName,
    meta: [
      [tx("कक्षा-विषय", "Class-subject"), c.csLabel],
      [tx("मिति", "Date"), displayDate(d.planDate, c.datePref)],
      [tx("पाठको शीर्षक", "Lesson title"), d.title],
      [tx("LH", "LH"), String(d.lh)],
      [tx("स्थिति", "Status"), c.statusLabel(status)],
    ],
    headers: [tx("चरण", "Step"), tx("विवरण", "Details")],
    rows: [
      [tx("उद्देश्य", "Objectives"), d.objectives || "—"],
      ...steps.map((x, i): (string | number)[] => [`${i + 1}`, x]),
      [tx("सामग्री", "Resources"), d.resources || "—"],
      [tx("मूल्याङ्कन", "Assessment"), d.assessment || "—"],
    ],
  };
}

/** Database row → draft (सम्पादनका लागि) */
export const unitToDraft = (u: UnitRow): UnitDraft => ({
  unitNo: u.unitNo, title: u.title, topics: u.topics, plannedLh: u.plannedLh,
  startDate: u.startDate ?? "", endDate: u.endDate ?? "", methods: u.methods, materials: u.materials, assessment: u.assessment,
});

export const lessonToDraft = (l: LessonRow): LessonDraft => ({
  unitId: l.unitId ?? "", planDate: l.planDate, lh: l.lh, title: l.title, objectives: l.objectives,
  steps: l.steps.join("\n"), resources: l.resources, assessment: l.assessment,
});
