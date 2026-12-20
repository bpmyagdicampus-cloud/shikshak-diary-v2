/** Student ID <-> synthetic login email helper for default student sign-in */

export const STUDENT_DEFAULT_PASSWORD = "student@1234";
export const STUDENT_EMAIL_DOMAIN = "student.shikshakdiary.app";

export function studentEmailOf(studentCode: string): string {
  const clean = studentCode.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  return `${clean}@${STUDENT_EMAIL_DOMAIN}`;
}

export function normalizeLoginIdentifier(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  return studentEmailOf(trimmed);
}

/**
 * Builds student code prefix like "2082bbs", "2083bed", "2026bicte".
 * - Year: first 4-digit year from academic year label (e.g. "2082/83" -> "2082", "2026-27" -> "2026").
 * - Program code: first word of class name with dots/punctuation removed, lowercase (e.g. "B.B.S. I Year" -> "bbs").
 */
export function buildStudentCodePrefix(yearName: string, className: string): string {
  const yearMatch = (yearName || "").match(/\d{4}/);
  const year = yearMatch ? yearMatch[0] : "2083";

  // Remove dots inside acronyms like "B.B.S." -> "BBS" before splitting words
  const normalizedClass = (className || "").replace(/\./g, "").trim();
  const firstToken = normalizedClass.split(/\s+/)[0] || "";
  const prog = firstToken.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "st";

  return `${year}${prog}`;
}
