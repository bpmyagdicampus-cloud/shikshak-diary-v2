import { z } from "zod";

/**
 * फारम validation (Zod). Schema ले error code मात्र फर्काउँछ;
 * UI मा नेपाली/English सन्देश FieldError ले tx() मार्फत देखाउँछ (भाषा नियम अनुसार).
 */

export const ERR = {
  required: "REQUIRED",
  lhRange: "LH_RANGE",
  presentExceeds: "PRESENT_EXCEEDS",
  tooLong: "TOO_LONG",
  phone: "PHONE",
  email: "EMAIL",
  pwdShort: "PWD_SHORT",
  dateOrder: "DATE_ORDER",
  negative: "NEGATIVE",
} as const;

export type ErrCode = (typeof ERR)[keyof typeof ERR];

const PHONE_RE = /^[0-9+\-\s]{7,15}$/;
const num = (code: ErrCode) => z.number({ invalid_type_error: code, required_error: code });

/* ---- दैनिक डायरी ---- */
export const diarySchema = z
  .object({
    classSubjectId: z.string().min(1, ERR.required),
    topic: z.string().trim().min(1, ERR.required).max(300, ERR.tooLong),
    lh: num(ERR.lhRange).min(0.5, ERR.lhRange).max(12, ERR.lhRange),
    totalStudents: num(ERR.required).int(ERR.required).min(0, ERR.negative),
    presentCount: num(ERR.required).int(ERR.required).min(0, ERR.negative),
    absentCount: num(ERR.required).int(ERR.required).min(0, ERR.negative),
  })
  .refine((d) => d.presentCount + d.absentCount <= d.totalStudents, {
    message: ERR.presentExceeds,
    path: ["presentCount"],
  });

/* ---- एकाइ योजना ---- */
export const unitSchema = z
  .object({
    title: z.string().trim().min(1, ERR.required).max(200, ERR.tooLong),
    plannedLh: num(ERR.required).min(0, ERR.negative).max(500, ERR.lhRange),
    startDate: z.string(),
    endDate: z.string(),
  })
  .refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, {
    message: ERR.dateOrder,
    path: ["endDate"],
  });

/* ---- दैनिक पाठ योजना ---- */
export const lessonSchema = z.object({
  title: z.string().trim().min(1, ERR.required).max(200, ERR.tooLong),
  planDate: z.string().min(1, ERR.required),
  lh: num(ERR.lhRange).min(0.5, ERR.lhRange).max(12, ERR.lhRange),
});

/* ---- Blended lesson plan ---- */
export const blendedSchema = z.object({
  title: z.string().trim().min(1, ERR.required).max(200, ERR.tooLong),
  planDate: z.string().min(1, ERR.required),
});

/* ---- विद्यार्थी ---- */
export const studentSchema = z.object({
  name: z.string().trim().min(1, ERR.required).max(120, ERR.tooLong),
  roll: z.string().trim().max(20, ERR.tooLong),
  phone: z.string().trim().refine((v) => v === "" || PHONE_RE.test(v), { message: ERR.phone }),
  guardianPhone: z.string().trim().refine((v) => v === "" || PHONE_RE.test(v), { message: ERR.phone }),
});

/* ---- नयाँ प्रयोगकर्ता ---- */
export const newUserSchema = z.object({
  email: z.string().trim().email(ERR.email),
  fullName: z.string().trim().min(1, ERR.required).max(120, ERR.tooLong),
  password: z.string().refine((v) => v === "" || v.length >= 8, { message: ERR.pwdShort }),
});

/** Zod issues → { field: code } (पहिलो सन्देश मात्र) */
export function fieldErrors(err: z.ZodError): Record<string, ErrCode> {
  const out: Record<string, ErrCode> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "_form");
    if (!out[key]) out[key] = issue.message as ErrCode;
  }
  return out;
}

/* ---- मूल्याङ्कन (Records → Student assessment) ---- */
export const assessmentSchema = z.object({
  kind: z.string().min(1, ERR.required),
  title: z.string().trim().max(200, ERR.tooLong),
  fullMarks: num(ERR.required).min(0.5, ERR.negative).max(1000, ERR.lhRange),
  date: z.string().min(1, ERR.required),
});

/* ---- शिक्षण बाहेकका क्रियाकलाप ---- */
export const activitySchema = z.object({
  categoryId: z.string().min(1, ERR.required),
  date: z.string().min(1, ERR.required),
  title: z.string().trim().min(1, ERR.required).max(200, ERR.tooLong),
  quantity: num(ERR.required).min(0.01, ERR.negative).max(1000, ERR.lhRange),
});

/* ---- शिक्षणबाहेक गतिविधि ---- */

/* ---- सहकर्मी शिक्षण अवलोकन ---- */
export const peerSchema = z.object({
  observedId: z.string().min(1, ERR.required),
  date: z.string().min(1, ERR.required),
  topic: z.string().trim().min(1, ERR.required).max(200, ERR.tooLong),
  studentsCount: num(ERR.required).int(ERR.required).min(0, ERR.negative),
  scores: z.array(z.number().int().min(1, ERR.lhRange).max(5, ERR.lhRange)).length(10, ERR.required),
});

/* ---- नोट र रिमाइन्डर ---- */
export const noteSchema = z.object({
  date: z.string().min(1, ERR.required),
  category: z.string().min(1, ERR.required),
  title: z.string().trim().min(1, ERR.required).max(200, ERR.tooLong),
});
