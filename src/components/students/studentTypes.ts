/** विद्यार्थी UI का साझा प्रकार (v40: विस्तारित व्यक्तिगत, ठेगाना र अभिभावक विवरण सहित) */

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
  // Extended v40 fields (student email ONLY; no parent/guardian emails)
  regDateBs?: string;
  emisCode?: string;
  regNo?: string;
  symbolNo?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  nameNe?: string;
  ethnicity?: string;
  nationality?: string;
  gender?: string;
  dobBs?: string;
  dobAd?: string;
  bloodGroup?: string;
  housePhone?: string;
  email?: string;
  permProvince?: string;
  permDistrict?: string;
  permPalika?: string;
  permWard?: string;
  tempProvince?: string;
  tempDistrict?: string;
  tempPalika?: string;
  tempWard?: string;
  tempAddress?: string;
  tempSameAsPerm?: boolean;
  fatherName?: string;
  fatherPhone?: string;
  motherName?: string;
  motherPhone?: string;
  localGuardianName?: string;
  localGuardianPhone?: string;
  localGuardianRelation?: string;
  localGuardianAddress?: string;
  photoDataUrl?: string;
}

export interface StudentDraft {
  // Core academic & legacy-compatible fields
  name: string;
  roll: string;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  classId: string;
  sectionId: string;
  loginRequested: boolean;
  // Extended v40 personal fields
  studentCode: string;
  regDateBs: string;
  emisCode: string;
  firstName: string;
  middleName: string;
  lastName: string;
  nameNe: string;
  ethnicity: string;
  nationality: string;
  gender: string;
  dobBs: string;
  dobAd: string;
  bloodGroup: string;
  housePhone: string;
  email: string; // Student email ONLY
  // Addresses
  permProvince: string;
  permDistrict: string;
  permPalika: string;
  permWard: string;
  tempSameAsPerm: boolean;
  tempProvince: string;
  tempDistrict: string;
  tempPalika: string;
  tempWard: string;
  tempAddress: string;
  // Guardians (NO emails for Father/Mother/Local Guardian)
  fatherName: string;
  fatherPhone: string;
  motherName: string;
  motherPhone: string;
  localGuardianName: string;
  localGuardianPhone: string;
  localGuardianRelation: string;
  localGuardianAddress: string;
  // Photo
  photoDataUrl: string;
  optionalSubjectIds?: string[];
}

export const UNASSIGNED = "__unassigned__";

export const blankDraft = (): StudentDraft => ({
  name: "",
  roll: "",
  address: "",
  phone: "",
  guardianName: "",
  guardianPhone: "",
  classId: "",
  sectionId: "",
  loginRequested: false,
  studentCode: "",
  regDateBs: "",
  emisCode: "",
  firstName: "",
  middleName: "",
  lastName: "",
  nameNe: "",
  ethnicity: "",
  nationality: "Nepali",
  gender: "",
  dobBs: "",
  dobAd: "",
  bloodGroup: "",
  housePhone: "",
  email: "",
  permProvince: "",
  permDistrict: "",
  permPalika: "",
  permWard: "",
  tempSameAsPerm: false,
  tempProvince: "",
  tempDistrict: "",
  tempPalika: "",
  tempWard: "",
  tempAddress: "",
  fatherName: "",
  fatherPhone: "",
  motherName: "",
  motherPhone: "",
  localGuardianName: "",
  localGuardianPhone: "",
  localGuardianRelation: "",
  localGuardianAddress: "",
  photoDataUrl: "",
  optionalSubjectIds: [],
});

export function draftIsDirty(d: StudentDraft): boolean {
  const b = blankDraft();
  return (Object.keys(b) as (keyof StudentDraft)[]).some((k) => {
    if (k === "optionalSubjectIds") return (d.optionalSubjectIds?.length ?? 0) > 0;
    return d[k] !== b[k];
  });
}

export type StudentActionKey = "view" | "edit" | "sqc" | "login" | "toggle" | "delete";

export interface StudentAction {
  key: StudentActionKey;
  label: string;
  onClick: () => void;
  danger?: boolean;
}
