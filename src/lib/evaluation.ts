/**
 * आन्तरिक मूल्याङ्कन गणना (शुद्ध functions).
 * - attendance भाग: विद्यार्थीको उपस्थित सत्र ÷ जम्मा सत्र × भार
 * - अन्य प्रकार: सबै मूल्याङ्कनको प्राप्ताङ्क ÷ पूर्णाङ्क को औसत × भार
 * - कुनै भागमा डाटा नभए null (जम्मामा गणना हुँदैन)।
 */

export interface PartDef { typeCode: string; weight: number }

export interface AttendanceSession { entryId: string; present: boolean; studentId: string }

export interface AssessmentWithMarks {
  typeCode: string;
  fullMarks: number;
  marks: Record<string, number>; // studentId → marks
}

export function attendancePart(studentId: string, rows: AttendanceSession[], weight: number): number | null {
  const mine = rows.filter((r) => r.studentId === studentId);
  if (mine.length === 0) return null;
  const present = mine.filter((r) => r.present).length;
  return (present / mine.length) * weight;
}

export function markPart(studentId: string, typeCode: string, all: AssessmentWithMarks[], weight: number): number | null {
  const ratios = all
    .filter((a) => a.typeCode === typeCode && a.fullMarks > 0 && a.marks[studentId] !== undefined)
    .map((a) => a.marks[studentId] / a.fullMarks);
  if (ratios.length === 0) return null;
  const avg = ratios.reduce((s, r) => s + r, 0) / ratios.length;
  return avg * weight;
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** सबै भागको जोड़ (null छोडेर) */
export function total(parts: Record<string, number | null>): number {
  return round1(Object.values(parts).reduce<number>((s, v) => s + (v ?? 0), 0));
}

export function validateWeights(parts: PartDef[], fullMarks: number): string | null {
  if (parts.length === 0) return "NO_PARTS";
  if (parts.some((p) => !(p.weight > 0))) return "BAD_WEIGHT";
  const sum = parts.reduce((s, p) => s + p.weight, 0);
  if (Math.abs(sum - fullMarks) > 0.001) return "WEIGHT_MISMATCH";
  return null;
}
