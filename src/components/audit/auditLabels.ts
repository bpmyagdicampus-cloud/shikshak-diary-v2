import type { AuditAction, AuditEntity } from "../../lib/audit";

/** कार्य र entity सूची (लेबल tx बाट, UI मा) */
export const ACTION_LIST: AuditAction[] = ["create", "update", "delete", "submit", "approve", "import", "sqc_set", "login_request"];
export const ENTITY_LIST: AuditEntity[] = ["diary", "course_unit", "lesson_plan", "student", "member"];
