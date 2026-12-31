import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";

/* ------------------------------------------------------------------ */
/* Row types (DB schema अनुसार)                                         */
/* ------------------------------------------------------------------ */

export interface DepartmentRow {
  id: string;
  name: string;
  name_en: string | null;
}

export interface ProgramRow {
  id: string;
  name: string;
  name_en: string | null;
  full_name?: string | null;
  department_id: string;
}

export interface ClassRow {
  id: string;
  name: string;
  name_en: string | null;
  department_id?: string | null;
  program_id: string | null;
  academic_year_id: string;
}

export interface SectionRow {
  id: string;
  name: string;
  class_id: string;
}

export interface SubjectRow {
  id: string;
  name: string;
  name_en: string | null;
  code: string | null;
  department_id: string;
  program_id?: string | null;
  class_id?: string | null;
  theory_full_marks?: number | null;
  practical_full_marks?: number | null;
}

export interface TeacherRow {
  user_id: string;
  full_name: string;
  isAdmin?: boolean;
}

export type LoadStatus = "idle" | "loading" | "ready" | "error";

export interface ListState<T> {
  items: T[];
  status: LoadStatus;
  errorMessage: string | null;
}

/* ------------------------------------------------------------------ */
/* Generic helpers                                                     */
/* ------------------------------------------------------------------ */

interface QueryResult {
  data: unknown;
  error: { message: string } | null;
}

/** Supabase query को परिणाम; error भए throw (caller ले toast देखाउँछ) */
async function rowsOf<T>(query: PromiseLike<QueryResult>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown) as T[];
}

/**
 * सूची लोड गर्ने एकीकृत hook।
 * enabled=false भए fetch गर्दैन; deps परिवर्तनमा पुनः लोड; cleanup मा race रोक्छ।
 */
function useList<T>(enabled: boolean, deps: ReadonlyArray<unknown>, fetcher: () => Promise<T[]>): ListState<T> {
  const [state, setState] = useState<ListState<T>>({ items: [], status: "idle", errorMessage: null });

  useEffect(() => {
    if (!enabled) {
      setState({ items: [], status: "idle", errorMessage: null });
      return;
    }
    let cancelled = false;
    setState((prev) => ({ ...prev, status: "loading", errorMessage: null }));
    fetcher()
      .then((items) => {
        if (!cancelled) setState({ items, status: "ready", errorMessage: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Unknown error";
        toast.error(message);
        setState({ items: [], status: "error", errorMessage: message });
      });
    return () => {
      cancelled = true;
    };
    // fetcher जानाजान deps मार्फत नियन्त्रित हुन्छ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return state;
}

/* ------------------------------------------------------------------ */
/* Hierarchy hooks: Department → Program → Class → Section              */
/* ------------------------------------------------------------------ */

export function useDepartments(orgId: string | null): ListState<DepartmentRow> {
  return useList<DepartmentRow>(!!orgId, [orgId], () =>
    rowsOf<DepartmentRow>(
      supabase
        .from("departments")
        .select("id,name,name_en")
        .eq("org_id", orgId ?? "")
        .is("archived_at", null)
        .order("name")
    )
  );
}

export function usePrograms(departmentId: string | null, orgId?: string | null): ListState<ProgramRow> {
  return useList<ProgramRow>(!!departmentId || !!orgId, [departmentId ?? "", orgId ?? ""], async () => {
    let q = supabase
      .from("programs")
      .select("id,name,name_en,full_name,department_id")
      .is("archived_at", null)
      .order("name");
    if (departmentId) q = q.eq("department_id", departmentId);
    else if (orgId) q = q.eq("org_id", orgId);

    const res = await q;
    if (res.error && /column .* does not exist/i.test(res.error.message)) {
      let fb = supabase
        .from("programs")
        .select("id,name,name_en,department_id")
        .is("archived_at", null)
        .order("name");
      if (departmentId) fb = fb.eq("department_id", departmentId);
      else if (orgId) fb = fb.eq("org_id", orgId);
      return rowsOf<ProgramRow>(fb);
    }
    if (res.error) throw new Error(res.error.message);
    return ((res.data ?? []) as unknown) as ProgramRow[];
  });
}

export function useClasses(
  programId: string | null,
  academicYearId: string | null,
  orgId?: string | null,
  departmentId?: string | null
): ListState<ClassRow> {
  return useList<ClassRow>(
    !!academicYearId && (!!programId || !!departmentId || !!orgId),
    [programId ?? "", academicYearId ?? "", orgId ?? "", departmentId ?? ""],
    () => {
      let q = supabase
        .from("classes")
        .select("id,name,name_en,department_id,program_id,academic_year_id")
        .eq("academic_year_id", academicYearId ?? "")
        .is("archived_at", null)
        .order("name");
      if (programId) q = q.eq("program_id", programId);
      else if (departmentId) q = q.eq("department_id", departmentId);
      else if (orgId) q = q.eq("org_id", orgId);
      return rowsOf<ClassRow>(q);
    }
  );
}

export function useSections(classId: string | null): ListState<SectionRow> {
  return useList<SectionRow>(!!classId, [classId], () =>
    rowsOf<SectionRow>(
      supabase
        .from("sections")
        .select("id,name,class_id")
        .eq("class_id", classId ?? "")
        .is("archived_at", null)
        .order("name")
    )
  );
}

/* ------------------------------------------------------------------ */
/* Subject & teacher helpers                                           */
/* ------------------------------------------------------------------ */

/**
 * विभाग मात्र छान्दा त्यस विभागका सबै सक्रिय विषय फर्काउँछ;
 * कक्षा पनि छान्दा सोही कक्षा (र अघिल्ला वर्षका सोही नामका कक्षा) का विषय मात्र फर्काउँछ।
 */
export function useSubjects(
  departmentId: string | null,
  programId?: string | null,
  classId?: string | null,
  className?: string | null
): ListState<SubjectRow> {
  return useList<SubjectRow>(
    !!departmentId,
    [departmentId ?? "", programId ?? "", classId ?? "", className ?? ""],
    async () => {
      if (!departmentId) return [];

      let subRows: SubjectRow[] = [];
      const extRes = await supabase
        .from("subjects")
        .select("id,name,name_en,code,department_id,program_id,class_id,theory_full_marks,practical_full_marks")
        .eq("department_id", departmentId)
        .is("archived_at", null)
        .order("name");
      if (extRes.error && /column .* does not exist/i.test(extRes.error.message)) {
        subRows = await rowsOf<SubjectRow>(
          supabase
            .from("subjects")
            .select("id,name,name_en,code,department_id")
            .eq("department_id", departmentId)
            .is("archived_at", null)
            .order("name")
        );
      } else if (extRes.error) {
        throw new Error(extRes.error.message);
      } else {
        subRows = ((extRes.data ?? []) as unknown) as SubjectRow[];
      }

      // विभाग मात्र छानिएको छ (कक्षा छानिएको छैन) -> विभागका सबै विषय देखाउने
      if (!classId) return subRows;

      // कक्षा छानिएको छ -> यही कक्षा (वा सोही कार्यक्रममा यही नाम भएका अघिल्ला वर्षका कक्षा) का विषय मात्र देखाउने
      let matchingClassIds = [classId];
      if (programId && className) {
        const sibRes = await supabase
          .from("classes")
          .select("id")
          .eq("program_id", programId)
          .eq("name", className);
        if (!sibRes.error && sibRes.data) {
          const ids = ((sibRes.data as unknown) as { id: string }[]).map((x) => x.id);
          if (ids.length > 0) matchingClassIds = Array.from(new Set([classId, ...ids]));
        }
      }

      const csRes = await supabase
        .from("class_subjects")
        .select("subject_id")
        .in("class_id", matchingClassIds);
      const linkedSubjectIds = new Set<string>(
        !csRes.error && csRes.data
          ? ((csRes.data as unknown) as { subject_id: string }[]).map((x) => x.subject_id)
          : []
      );

      const matchingClassIdSet = new Set(matchingClassIds);
      return subRows.filter(
        (s) => linkedSubjectIds.has(s.id) || (!!s.class_id && matchingClassIdSet.has(s.class_id))
      );
    }
  );
}

/** विभागका सक्रिय शिक्षक, विभागीय प्रमुख तथा क्याम्पस एडमिन (नाम सहित) */
export function useTeachers(orgId: string | null, departmentId: string | null): ListState<TeacherRow> {
  return useList<TeacherRow>(!!orgId && !!departmentId, [orgId, departmentId], async () => {
    const memberships = await rowsOf<{ user_id: string; role: string; department_id: string | null }>(
      supabase
        .from("memberships")
        .select("user_id,role,department_id")
        .eq("org_id", orgId ?? "")
        .in("role", ["teacher", "department_head", "admin"])
        .eq("is_active", true)
    );
    const eligible = memberships.filter(
      (m) => m.role === "admin" || m.department_id === departmentId
    );
    const adminUserIds = new Set(
      eligible.filter((m) => m.role === "admin").map((m) => m.user_id)
    );
    const ids = [...new Set(eligible.map((m) => m.user_id))];
    if (!ids.length) return [];
    const profiles = await rowsOf<{ id: string; full_name: string }>(
      supabase.from("profiles").select("id,full_name").in("id", ids)
    );
    return profiles
      .map((p) => ({
        user_id: p.id,
        full_name: p.full_name,
        isAdmin: adminUserIds.has(p.id),
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));
  });
}
