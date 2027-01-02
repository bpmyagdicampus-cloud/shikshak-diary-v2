import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { useAuth } from "../lib/auth";
import { fetchUserTeachingDeptIds } from "../lib/routineScope";

export type PlanStatus = "draft" | "submitted" | "approved";

export interface MyClassSubject {
  id: string;
  classId: string;
  departmentId: string;
  departmentNameNe: string;
  departmentNameEn: string | null;
  programId: string | null;
  programNameNe: string | null;
  programNameEn: string | null;
  classNameNe: string;
  classNameEn: string | null;
  subjectNameNe: string;
  subjectNameEn: string | null;
  teacherUserId: string | null;
  teacherName: string | null;
  totalLh: number;
}

export interface UnitRow {
  id: string;
  classSubjectId: string;
  unitNo: number;
  title: string;
  topics: string;
  plannedLh: number;
  startDate: string | null;
  endDate: string | null;
  methods: string;
  materials: string;
  assessment: string;
  status: PlanStatus;
  teacherUserId: string | null;
}

export interface LessonRow {
  id: string;
  classSubjectId: string;
  unitId: string | null;
  planDate: string;
  lh: number;
  title: string;
  objectives: string;
  steps: string[];
  resources: string;
  assessment: string;
  status: PlanStatus;
  teacherUserId: string;
}

export interface UnitDraft {
  unitNo: number;
  title: string;
  topics: string;
  plannedLh: number;
  startDate: string;
  endDate: string;
  methods: string;
  materials: string;
  assessment: string;
}

export interface LessonDraft {
  unitId: string;
  planDate: string;
  lh: number;
  title: string;
  objectives: string;
  steps: string;
  resources: string;
  assessment: string;
}

interface CsRow {
  id: string;
  class_id: string;
  subject_id: string;
  teacher_user_id: string | null;
  total_lh: number;
}

interface UnitDb {
  id: string;
  class_subject_id: string;
  unit_no: number;
  title: string;
  topics: string;
  planned_lh: number | string;
  start_date: string | null;
  end_date: string | null;
  methods: string;
  materials: string;
  assessment: string;
  status: PlanStatus;
}

interface LessonDb {
  id: string;
  class_subject_id: string;
  unit_id: string | null;
  plan_date: string;
  lh: number | string;
  title: string;
  objectives: string;
  steps: unknown;
  resources: string;
  assessment: string;
  status: PlanStatus;
  teacher_user_id: string;
}

const NUMERIC_MIN = 0;
const LH_MAX = 12;

/**
 * शिक्षक: आफूलाई तोकिएका कक्षा-विषय (विभाग र कार्यक्रम स्वतः सहित)
 * एडमिन/विभागीय प्रमुख: क्याम्पस/विभागका सबै कक्षा-विषय (विभाग → कार्यक्रम → विषय छान्न मिल्ने)
 */
export function useMyClassSubjectsForPlan(showAllForAdmin = false): {
  items: MyClassSubject[];
  loading: boolean;
  error: string | null;
} {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const { can, activeMemberships } = useAuth();
  const isFullAdmin = showAllForAdmin || can.campusAdmin || can.superAdmin;
  const [items, setItems] = useState<MyClassSubject[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId || !userId) {
      setItems([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [cs, clsDeptsRes, teachingDeptIds] = await Promise.all([
          supabase
            .from("class_subjects")
            .select("id,class_id,subject_id,teacher_user_id,total_lh")
            .eq("org_id", orgId)
            .is("archived_at", null),
          supabase.from("classes").select("id,department_id").eq("org_id", orgId),
          isFullAdmin
            ? Promise.resolve(new Set<string>())
            : fetchUserTeachingDeptIds(orgId, userId, activeMemberships),
        ]);
        if (cs.error) throw new Error(cs.error.message);
        const deptByClass = new Map(
          ((clsDeptsRes.data ?? []) as { id: string; department_id: string | null }[]).map((c) => [c.id, c.department_id]),
        );

        const allRows = ((cs.data ?? []) as unknown) as CsRow[];
        const rows = allRows
          .filter((r) => {
            if (isFullAdmin) return true;
            if (r.teacher_user_id === userId) return true;
            const dId = deptByClass.get(r.class_id);
            return Boolean(dId && teachingDeptIds.has(dId));
          })
          .sort((a, b) => {
            const aMine = a.teacher_user_id === userId ? 0 : 1;
            const bMine = b.teacher_user_id === userId ? 0 : 1;
            return aMine - bMine;
          });

        if (!rows.length) {
          if (!cancelled) {
            setItems([]);
            setLoading(false);
          }
          return;
        }

        const classIds = [...new Set(rows.map((r) => r.class_id))];
        const subjIds = [...new Set(rows.map((r) => r.subject_id))];
        const teacherIds = [...new Set(rows.map((r) => r.teacher_user_id).filter((x): x is string => !!x))];

        const [cl, sj, dp, pr, pf] = await Promise.all([
          supabase.from("classes").select("id,name,name_en,department_id,program_id").in("id", classIds),
          supabase.from("subjects").select("id,name,name_en").in("id", subjIds),
          supabase.from("departments").select("id,name,name_en").eq("org_id", orgId),
          supabase.from("programs").select("id,name,name_en").eq("org_id", orgId),
          teacherIds.length
            ? supabase.from("profiles").select("id,full_name").in("id", teacherIds)
            : Promise.resolve({ data: [], error: null }),
        ]);
        if (cl.error) throw new Error(cl.error.message);
        if (sj.error) throw new Error(sj.error.message);

        const cMap = new Map(
          ((cl.data ?? []) as unknown as { id: string; name: string; name_en: string | null; department_id: string; program_id: string | null }[]).map((c) => [c.id, c])
        );
        const sMap = new Map(
          ((sj.data ?? []) as unknown as { id: string; name: string; name_en: string | null }[]).map((s) => [s.id, s])
        );
        const dMap = new Map(
          ((dp.data ?? []) as unknown as { id: string; name: string; name_en: string | null }[]).map((d) => [d.id, d])
        );
        const pMap = new Map(
          ((pr.data ?? []) as unknown as { id: string; name: string; name_en: string | null }[]).map((p) => [p.id, p])
        );
        const tMap = new Map(
          ((pf.data ?? []) as unknown as { id: string; full_name: string }[]).map((t) => [t.id, t.full_name])
        );

        if (!cancelled) {
          setItems(
            rows
              .map((r) => {
                const c = cMap.get(r.class_id);
                const s = sMap.get(r.subject_id);
                const d = c?.department_id ? dMap.get(c.department_id) : undefined;
                const p = c?.program_id ? pMap.get(c.program_id) : undefined;
                return {
                  id: r.id,
                  classId: r.class_id,
                  departmentId: c?.department_id ?? "",
                  departmentNameNe: d?.name ?? "—",
                  departmentNameEn: d?.name_en ?? null,
                  programId: c?.program_id ?? null,
                  programNameNe: p?.name ?? null,
                  programNameEn: p?.name_en ?? null,
                  classNameNe: c?.name ?? "—",
                  classNameEn: c?.name_en ?? null,
                  subjectNameNe: s?.name ?? "—",
                  subjectNameEn: s?.name_en ?? null,
                  teacherUserId: r.teacher_user_id,
                  teacherName: r.teacher_user_id ? tMap.get(r.teacher_user_id) ?? null : null,
                  totalLh: r.total_lh,
                };
              })
              .sort((a, b) => a.classNameNe.localeCompare(b.classNameNe) || a.subjectNameNe.localeCompare(b.subjectNameNe))
          );
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId, userId, isFullAdmin, activeMemberships]);

  return { items, loading, error };
}

/** कक्षा-विषयका एकाइ र पाठ योजना */
export function usePlanning(classSubjectId: string | null) {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [lessons, setLessons] = useState<LessonRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!classSubjectId) {
      setUnits([]);
      setLessons([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [u, l] = await Promise.all([
        supabase.from("course_units").select("*").eq("class_subject_id", classSubjectId).is("archived_at", null).order("unit_no"),
        supabase.from("lesson_plans").select("*").eq("class_subject_id", classSubjectId).order("plan_date", { ascending: false }),
      ]);
      if (u.error) throw new Error(u.error.message);
      if (l.error) throw new Error(l.error.message);
      setUnits(
        ((u.data ?? []) as unknown as UnitDb[]).map((x) => ({
          id: x.id,
          classSubjectId: x.class_subject_id,
          unitNo: x.unit_no,
          title: x.title,
          topics: x.topics,
          plannedLh: Number(x.planned_lh),
          startDate: x.start_date,
          endDate: x.end_date,
          methods: x.methods,
          materials: x.materials,
          assessment: x.assessment,
          status: x.status,
          teacherUserId: null,
        }))
      );
      setLessons(
        ((l.data ?? []) as unknown as LessonDb[]).map((x) => ({
          id: x.id,
          classSubjectId: x.class_subject_id,
          unitId: x.unit_id,
          planDate: x.plan_date,
          lh: Number(x.lh),
          title: x.title,
          objectives: x.objectives,
          steps: Array.isArray(x.steps) ? (x.steps as unknown[]).map((s) => String(s)) : [],
          resources: x.resources,
          assessment: x.assessment,
          status: x.status,
          teacherUserId: x.teacher_user_id,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [classSubjectId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** एकाइ: बचत (नयाँ वा सम्पादन). त्रुटि भए सन्देश फर्काउँछ */
  const saveUnit = async (d: UnitDraft, id: string | null): Promise<string | null> => {
    if (!classSubjectId) return "select_class";
    if (!d.title.trim()) return "title_required";
    if (!Number.isFinite(d.plannedLh) || d.plannedLh < NUMERIC_MIN) return "bad_lh";
    if (d.startDate && d.endDate && d.endDate < d.startDate) return "bad_dates";
    const row = {
      unit_no: d.unitNo,
      title: d.title.trim(),
      topics: d.topics.trim(),
      planned_lh: d.plannedLh,
      start_date: d.startDate || null,
      end_date: d.endDate || null,
      methods: d.methods.trim(),
      materials: d.materials.trim(),
      assessment: d.assessment.trim(),
    };
    const res = id
      ? await supabase.from("course_units").update(row).eq("id", id)
      : await supabase.from("course_units").insert({ ...row, class_subject_id: classSubjectId });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  /** Excel बाट एकैपटक धेरै एकाइ थप्ने */
  const bulkInsertUnits = async (drafts: UnitDraft[]): Promise<string | null> => {
    if (!classSubjectId) return "select_class";
    if (!drafts.length) return "No valid rows";
    const payload = drafts.map((d, idx) => ({
      class_subject_id: classSubjectId,
      unit_no: d.unitNo || units.length + idx + 1,
      title: d.title.trim(),
      topics: d.topics.trim(),
      planned_lh: Number.isFinite(d.plannedLh) && d.plannedLh >= 0 ? d.plannedLh : 0,
      start_date: d.startDate || null,
      end_date: d.endDate || null,
      methods: d.methods.trim(),
      materials: d.materials.trim(),
      assessment: d.assessment.trim(),
      status: "draft" as const,
    }));
    const res = await supabase.from("course_units").insert(payload);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  /** सबै मस्यौदा एकाइहरू एकैचोटि स्वीकृतिका लागि पेस गर्ने */
  const submitAllDraftUnits = async (): Promise<string | null> => {
    if (!classSubjectId) return "select_class";
    const draftIds = units.filter((u) => u.status === "draft").map((u) => u.id);
    if (!draftIds.length) return null;
    const res = await supabase.from("course_units").update({ status: "submitted" }).in("id", draftIds);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  /** पाठ योजना: बचत */
  const saveLesson = async (d: LessonDraft, id: string | null): Promise<string | null> => {
    if (!classSubjectId || !userId) return "select_class";
    if (!d.title.trim()) return "title_required";
    if (!d.planDate) return "bad_date";
    if (!Number.isFinite(d.lh) || d.lh <= 0 || d.lh > LH_MAX) return "bad_lh";
    const steps = d.steps
      .split("\n")
      .map((x) => x.trim())
      .filter((x) => x.length > 0);
    const row = {
      unit_id: d.unitId || null,
      plan_date: d.planDate,
      lh: d.lh,
      title: d.title.trim(),
      objectives: d.objectives.trim(),
      steps,
      resources: d.resources.trim(),
      assessment: d.assessment.trim(),
    };
    const res = id
      ? await supabase.from("lesson_plans").update(row).eq("id", id)
      : await supabase.from("lesson_plans").insert({ ...row, class_subject_id: classSubjectId, teacher_user_id: userId });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  /** स्थिति परिवर्तन: draft ↔ submitted (शिक्षक), approved / draft (विभाग प्रमुख) */
  const setStatus = async (table: "course_units" | "lesson_plans", id: string, status: PlanStatus): Promise<string | null> => {
    const extra = status === "approved" ? { approved_at: new Date().toISOString(), approved_by: userId } : {};
    const res = await supabase.from(table).update({ status, ...extra }).eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (table: "course_units" | "lesson_plans", id: string): Promise<string | null> => {
    const res = await supabase.from(table).delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return {
    units,
    lessons,
    loading,
    error,
    reload,
    saveUnit,
    bulkInsertUnits,
    submitAllDraftUnits,
    saveLesson,
    setStatus,
    remove,
    userId,
  };
}
