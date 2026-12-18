/** विद्यार्थी UI का साझा प्रकार (Supabase logic होइन) */

export interface ClassLite { id: string; name: string; academic_year_id: string | null }
export interface SectionLite { id: string; name: string; class_id: string }
export interface YearLite { id: string; name: string; is_active: boolean }

export interface StudentRow {
  id: string;
  code: string;
  name: string;
  roll: string;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  loginRequested: boolean;
  hasLogin: boolean;
  active: boolean;
  classId: string | null;
  sectionId: string | null;
  yearId: string | null;
  classLabel: string;
  sectionLabel: string;
  yearLabel: string;
  isSqcRep: boolean;
}

export interface StudentDraft {
  name: string;
  roll: string;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  classId: string;
  sectionId: string;
  loginRequested: boolean;
}

export const UNASSIGNED = "__unassigned__";

export const blankDraft = (): StudentDraft => ({
  name: "", roll: "", address: "", phone: "", guardianName: "", guardianPhone: "", classId: "", sectionId: "", loginRequested: false,
});

export type StudentActionKey = "view" | "edit" | "sqc" | "login" | "toggle" | "delete";

export interface StudentAction {
  key: StudentActionKey;
  label: string;
  onClick: () => void;
  danger?: boolean;
}
