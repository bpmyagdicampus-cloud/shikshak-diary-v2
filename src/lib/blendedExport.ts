import type { ExportTable } from "./exporters";
import type { BlendedPlan } from "../hooks/useBlendedPlans";
import { displayDate } from "./dates";

/** Blended lesson plan → print/PDF/Word/Excel तालिका (पुरानो प्रणालीको १० खण्ड ढाँचा) */

interface Ctx {
  tx: (ne: string, en: string) => string;
  campusName: string;
  csLabel: string;
  datePref: "bs" | "ad";
  teacherName: string;
  deptHeadName: string;
  chiefName: string;
  statusLabel: string;
}

export function blendedExport(p: BlendedPlan, c: Ctx): ExportTable {
  const { tx } = c;
  const stepLines = p.steps.map((s, i) => [`${i + 1}`, s.time || "—", [s.teacher, s.student, s.method].filter(Boolean).join("\n") || "—"] as (string | number)[]);
  return {
    title: tx("ब्लेन्डेड लर्निङ पाठ योजना", "Blended Learning Lesson Plan"),
    campus: c.campusName,
    meta: [
      [tx("१. आधारभूत विवरण: कक्षा/विषय", "1. Basic information: Class/Subject"), c.csLabel],
      [tx("मिति", "Date"), displayDate(p.planDate, c.datePref)],
      [tx("पाठको विषय", "Lesson topic"), p.title],
      [tx("शिक्षण अवधि", "Teaching duration"), p.duration || "—"],
      [tx("शिक्षण मोडल", "Teaching model"), tx("ब्लेन्डेड लर्निङ", "Blended Learning")],
      [tx("स्थिति", "Status"), c.statusLabel],
    ],
    headers: [tx("खण्ड", "Section"), tx("विवरण", "Details")],
    rows: [
      [tx("२. सिकाइ परिणाम", "2. Learning outcomes"), p.outcomes || "—"],
      [tx("३. कक्षा पूर्व सिकाइ — शिक्षकको गतिविधि", "3. Pre-class — teacher's activities"), p.preTeacher || "—"],
      [tx("३. कक्षा पूर्व सिकाइ — विद्यार्थीको गतिविधि", "3. Pre-class — students' activities"), p.preStudent || "—"],
      [tx("३. कक्षा पूर्व सिकाइ — सामग्री", "3. Pre-class — materials"), p.preMaterials || "—"],
      [tx("४. कक्षा भित्रका क्रियाकलाप (समय / शिक्षक / विद्यार्थी / विधि)", "4. Face-to-face activities (time / teacher / students / method)"), stepLines.length ? stepLines.map((r) => `${r[1]}: ${r[2]}`).join("\n") : "—"],
      [tx("५. कक्षा पछिको सिकाइ — शिक्षक", "5. Post-class — teacher"), p.postTeacher || "—"],
      [tx("५. कक्षा पछिको सिकाइ — विद्यार्थी", "5. Post-class — students"), p.postStudent || "—"],
      [tx("असाइनमेन्ट", "Assignment"), p.assignment || "—"],
      [tx("६. सिकाइ स्रोत र प्रविधि", "6. Learning resources & technology"), p.resources || "—"],
      [tx("७. मूल्याङ्कन", "7. Assessment"), p.assessment || "—"],
      [tx("८. पृष्ठपोषण र सुधार — के राम्रो भयो", "8. Feedback — what worked well"), p.reflectionGood || "—"],
      [tx("८. पृष्ठपोषण र सुधार — अर्को पटक के सुधार्ने", "8. Feedback — what to improve next"), p.reflectionImprove || "—"],
    ],
    footer: undefined,
    signatures: [
      { role: tx("तयार गर्ने (शिक्षक)", "Prepared by (Teacher)"), name: c.teacherName },
      { role: tx("सदर गर्ने (विभागीय प्रमुख)", "Approved by (Department head)"), name: c.deptHeadName },
      { role: tx("प्रमाणित गर्ने (क्याम्पस प्रमुख)", "Certified by (Campus Chief)"), name: c.chiefName },
    ],
  };
}
