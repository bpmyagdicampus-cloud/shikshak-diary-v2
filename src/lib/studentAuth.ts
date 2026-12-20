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
