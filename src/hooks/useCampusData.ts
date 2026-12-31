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

export function usePrograms(departmentId: string | null): ListState<ProgramRow> {
  return useList<ProgramRow>(!!departmentId, [departmentId], async () => {
    const res = await supabase
      .from("programs")
      .select("id,name,name_en,full_name,department_id")
      .eq("department_id", departmentId ?? "")
      .is("archived_at", null)
      .order("name");
    if (res.error && /column .* does not exist/i.test(res.error.message)) {
      return rowsOf<ProgramRow>(
        supabase
          .from("programs")
          .select("id,name,name_en,department_id")
          .eq("department_id", departmentId ?? "")
          .is("archived_at", null)
          .order("name")
      );
    }
    if (res.error) throw new Error(res.error.message);
    return ((res.data ?? []) as unknown) as ProgramRow[];
  });
}

export function useClasses(programId: string | null, academicYearId: string | null): ListState<ClassRow> {
  return useList<ClassRow>(!!programId && !!academicYearId, [programId, academicYearId], () =>
    rowsOf<ClassRow>(
      supabase
        .from("classes")
        .select("id,name,name_en,program_id,academic_year_id")
        .eq("program_id", programId ?? "")
        .eq("academic_year_id", academicYearId ?? "")
        .is("archived_at", null)
        .order("name")
    )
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
 * छानिएको विभागका सबै सक्रिय विषय फर्काउँछ (Admin र Department Head दुवैले विभागका मौजुदा विषय देख्न र छान्न)।
 */
export function useSubjects(
  departmentId: string | null,
  _programId?: string | null,
  classId?: string | null,
  _className?: string | null
): ListState<SubjectRow> {
  return useList<SubjectRow>(
    !!departmentId && !!classId,
    [departmentId, classId ?? ""],
    async () => {
      if (!departmentId || !classId) return [];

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

      return subRows;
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
