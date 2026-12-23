import { UNASSIGNED, type StudentRow } from "./studentTypes";

/** फिल्टर तर्क (v43): शैक्षिक वर्ष, कक्षा, सेक्सन, वैकल्पिक विषय, स्थिति र खोज */

export type StatusFilter = "active" | "all" | "inactive";

export interface StudentFilterState {
  year: string;
  classId: string;
  sectionId: string;
  optionalSubjectId: string;
  status: StatusFilter;
  query: string;
}

export const EMPTY_FILTER: StudentFilterState = {
  year: "",
  classId: "",
  sectionId: "",
  optionalSubjectId: "",
  status: "active",
  query: "",
};

export function applyStudentFilter(
  rows: StudentRow[],
  f: StudentFilterState,
  subjectStudentMap?: Map<string, Set<string>>,
): StudentRow[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.status === "active" && !r.active) return false;
    if (f.status === "inactive" && r.active) return false;
    if (f.year === UNASSIGNED && r.sectionId !== null) return false;
    if (f.year && f.year !== UNASSIGNED && r.yearId !== f.year) return false;
    if (f.classId && r.classId !== f.classId) return false;
    if (f.sectionId && r.sectionId !== f.sectionId) return false;
    if (f.optionalSubjectId && subjectStudentMap) {
      const set = subjectStudentMap.get(f.optionalSubjectId);
      if (!set || !set.has(r.id)) return false;
    }
    if (
      q &&
      !(
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.roll.toLowerCase().includes(q)
      )
    ) {
      return false;
    }
    return true;
  });
}

export function activeFilterCount(f: StudentFilterState): number {
  return [
    f.year,
    f.classId,
    f.sectionId,
    f.optionalSubjectId,
    f.status !== "active" ? f.status : "",
    f.query.trim(),
  ].filter(Boolean).length;
}
