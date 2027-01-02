import { supabase } from "./supabase";
import { asRows } from "./crud";

export interface StudentClassScope {
  classIds: Set<string>;
  sectionIds: Set<string>;
  classNames: Set<string>;
}

export interface RoutineRowLike {
  id: string;
  routine_id?: string;
  year_label: string;
  group_label?: string | null;
  class_id?: string | null;
  section_id?: string | null;
}

export interface RoutineEntryLike {
  row_id: string;
  routine_id?: string;
  class_subject_id?: string | null;
  teacher_user_id?: string | null;
  teacher_name?: string | null;
}

/**
 * Resolves a logged-in student's enrolled class(es) and section(s)
 * using the actual schema: students -> section_students -> sections -> classes.
 */
export async function fetchStudentClassScope(orgId: string, userId: string): Promise<StudentClassScope> {
  const classIds = new Set<string>();
  const sectionIds = new Set<string>();
  const classNames = new Set<string>();

  const stRes = await supabase
    .from("students")
    .select("id")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .eq("is_active", true);

  const studentIds = asRows<{ id: string }>(stRes.data).map((s) => s.id);
  if (studentIds.length === 0) {
    return { classIds, sectionIds, classNames };
  }

  const ssRes = await supabase
    .from("section_students")
    .select("section_id")
    .in("student_id", studentIds);

  const secIds = Array.from(
    new Set(
      asRows<{ section_id: string | null }>(ssRes.data)
        .map((x) => x.section_id)
        .filter((x): x is string => Boolean(x)),
    ),
  );
  secIds.forEach((id) => sectionIds.add(id));

  if (secIds.length > 0) {
    const secRes = await supabase
      .from("sections")
      .select("id,class_id")
      .in("id", secIds);

    asRows<{ id: string; class_id: string | null }>(secRes.data).forEach((sec) => {
      if (sec.class_id) classIds.add(sec.class_id);
    });
  }

  if (classIds.size > 0) {
    const clsRes = await supabase
      .from("classes")
      .select("id,name,name_en")
      .in("id", Array.from(classIds));

    asRows<{ id: string; name: string; name_en: string | null }>(clsRes.data).forEach((c) => {
      if (c.name) classNames.add(c.name.trim().toLowerCase());
      if (c.name_en) classNames.add(c.name_en.trim().toLowerCase());
    });
  }

  return { classIds, sectionIds, classNames };
}

/**
 * Checks whether a daily_routine_rows row belongs to the student's class/section.
 */
export function rowMatchesStudentScope(row: RoutineRowLike | undefined | null, scope: StudentClassScope): boolean {
  if (!row) return false;
  if (scope.classIds.size === 0 && scope.classNames.size === 0) return false;

  if (row.class_id) {
    if (!scope.classIds.has(row.class_id)) return false;
    if (row.section_id && scope.sectionIds.size > 0 && !scope.sectionIds.has(row.section_id)) {
      return false;
    }
    return true;
  }

  const yl = row.year_label.trim().toLowerCase();
  if (!yl) return false;
  for (const cn of scope.classNames) {
    if (
      yl === cn ||
      yl.startsWith(`${cn} `) ||
      yl.startsWith(`${cn}(`) ||
      yl.startsWith(`${cn}-`) ||
      yl.startsWith(`${cn}·`)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Resolves a teacher's assigned class_subject IDs for the active campus.
 */
export async function fetchTeacherClassSubjectIds(orgId: string, userId: string): Promise<Set<string>> {
  const res = await supabase
    .from("class_subjects")
    .select("id")
    .eq("org_id", orgId)
    .eq("teacher_user_id", userId)
    .is("archived_at", null);

  return new Set(asRows<{ id: string }>(res.data).map((c) => c.id));
}

/**
 * Checks whether a daily_routine_entries entry belongs to the logged-in teacher/staff.
 */
export function entryMatchesTeacher(
  entry: RoutineEntryLike,
  userId: string | null,
  myCsIds: Set<string>,
  fullName: string | null | undefined,
): boolean {
  if (userId && entry.teacher_user_id === userId) return true;
  if (entry.class_subject_id && myCsIds.has(entry.class_subject_id)) return true;
  const myName = (fullName ?? "").trim().toLowerCase();
  const entryTeacher = (entry.teacher_name ?? "").trim().toLowerCase();
  if (myName.length >= 3 && entryTeacher.length >= 3) {
    if (entryTeacher === myName || entryTeacher.includes(myName)) return true;
    if (entryTeacher.length >= 5 && myName.includes(entryTeacher)) return true;
  }
  return false;
}

export interface DeptMembershipLike {
  role: string;
  department_id: string | null;
}

/**
 * Resolves ALL department IDs a teacher/department_head belongs to:
 *  - Active teacher / department_head memberships in the current campus
 *  - Plus departments of any class_subjects assigned directly to the user
 */
export async function fetchUserTeachingDeptIds(
  orgId: string,
  userId: string,
  activeMemberships: DeptMembershipLike[],
): Promise<Set<string>> {
  const deptIds = new Set<string>();
  for (const m of activeMemberships) {
    if ((m.role === "teacher" || m.role === "department_head") && m.department_id) {
      deptIds.add(m.department_id);
    }
  }

  const csRes = await supabase
    .from("class_subjects")
    .select("class_id")
    .eq("org_id", orgId)
    .eq("teacher_user_id", userId)
    .is("archived_at", null);

  const classIds = Array.from(
    new Set(
      asRows<{ class_id: string | null }>(csRes.data)
        .map((x) => x.class_id)
        .filter((x): x is string => Boolean(x)),
    ),
  );

  if (classIds.length > 0) {
    const clsRes = await supabase
      .from("classes")
      .select("department_id")
      .in("id", classIds);
    asRows<{ department_id: string | null }>(clsRes.data).forEach((c) => {
      if (c.department_id) deptIds.add(c.department_id);
    });
  }

  return deptIds;
}
