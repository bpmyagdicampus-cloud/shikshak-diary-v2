import { UNASSIGNED, type StudentRow } from "./studentTypes";

/** फिल्टर तर्क: सेक्सन-लिंक अनुसार; सेक्सन नभएका विद्यार्थी "तोकिएको छैन" मा कहिल्यै नहराउने */

export interface StudentFilterState {
  /* "" = all, UNASSIGNED = not assigned, otherwise academic_year id */
  year: string;
  /* "" = all */
  classId: string;
  sectionId: string;
  query: string;
}

export const EMPTY_FILTER: StudentFilterState = { year: "", classId: "", sectionId: "", query: "" };

export function applyStudentFilter(rows: StudentRow[], f: StudentFilterState): StudentRow[] {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.year === UNASSIGNED && r.sectionId !== null) return false;
    if (f.year && f.year !== UNASSIGNED && r.yearId !== f.year) return false;
    if (f.classId && r.classId !== f.classId) return false;
    if (f.sectionId && r.sectionId !== f.sectionId) return false;
    if (q && !(r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.roll.toLowerCase().includes(q))) return false;
    return true;
  });
}

export function activeFilterCount(f: StudentFilterState): number {
  return [f.year, f.classId, f.sectionId, f.query.trim()].filter(Boolean).length;
}
