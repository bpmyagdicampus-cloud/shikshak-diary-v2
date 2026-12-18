/**
 * प्रतिवेदन गणना (शुद्ध functions; UI/DB बाट स्वतन्त्र).
 * - उपस्थिति: भारित औसत = कुल उपस्थित ÷ कुल विद्यार्थी (कुल विद्यार्थी ० भएका प्रविष्टि बाहिर)।
 * - योजना स्वीकृत %: स्वीकृत ÷ कुल योजना।
 */

export interface AttendanceEntry { totalStudents: number; presentCount: number }

export function weightedAttendance(entries: AttendanceEntry[]): number | null {
  let present = 0;
  let total = 0;
  for (const e of entries) {
    if (e.totalStudents <= 0) continue;
    present += e.presentCount;
    total += e.totalStudents;
  }
  return total > 0 ? (present / total) * 100 : null;
}

export function pct(num: number, den: number): number | null {
  return den > 0 ? (num / den) * 100 : null;
}

/** प्रगति (०–१००, सीमित) */
export function progressPct(done: number, planned: number): number {
  if (planned <= 0) return 0;
  return Math.min(100, (done / planned) * 100);
}

/** प्रदर्शनका लागि एक दशमलव; null भए "—" */
export function fmtPct(v: number | null): string {
  return v === null ? "—" : `${v.toFixed(1)}%`;
}
