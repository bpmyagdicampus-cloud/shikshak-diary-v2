import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import type { PlanStatus } from "./usePlanning";

/** Blended lesson plans: blended_plans तालिका (CRUD). RLS र approval guard database मा छन्। */

export interface BlendedStep { time: string; teacher: string; student: string; method: string }

export interface BlendedPlan {
  id: string;
  classSubjectId: string;
  unitId: string | null;
  planDate: string;
  title: string;
  duration: string;
  outcomes: string;
  preTeacher: string;
  preStudent: string;
  preMaterials: string;
  steps: BlendedStep[];
  postTeacher: string;
  postStudent: string;
  assignment: string;
  resources: string;
  assessment: string;
  reflectionGood: string;
  reflectionImprove: string;
  status: PlanStatus;
}

export type BlendedDraft = Omit<BlendedPlan, "id" | "status" | "classSubjectId">;

export const emptyBlended = (): BlendedDraft => ({
  unitId: null, planDate: new Date().toISOString().slice(0, 10), title: "", duration: "", outcomes: "",
  preTeacher: "", preStudent: "", preMaterials: "", steps: [{ time: "", teacher: "", student: "", method: "" }],
  postTeacher: "", postStudent: "", assignment: "", resources: "", assessment: "", reflectionGood: "", reflectionImprove: "",
});

interface Row {
  id: string; class_subject_id: string; unit_id: string | null; plan_date: string; title: string; duration: string; outcomes: string;
  pre_teacher: string; pre_student: string; pre_materials: string; steps: unknown; post_teacher: string; post_student: string;
  assignment: string; resources: string; assessment: string; reflection_good: string; reflection_improve: string; status: PlanStatus;
}

const toPlan = (r: Row): BlendedPlan => ({
  id: r.id, classSubjectId: r.class_subject_id, unitId: r.unit_id, planDate: r.plan_date, title: r.title, duration: r.duration,
  outcomes: r.outcomes, preTeacher: r.pre_teacher, preStudent: r.pre_student, preMaterials: r.pre_materials,
  steps: Array.isArray(r.steps) ? (r.steps as BlendedStep[]) : [], postTeacher: r.post_teacher, postStudent: r.post_student,
  assignment: r.assignment, resources: r.resources, assessment: r.assessment, reflectionGood: r.reflection_good,
  reflectionImprove: r.reflection_improve, status: r.status,
});

export function useBlendedPlans(csId: string | null) {
  const [plans, setPlans] = useState<BlendedPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!csId) return setPlans([]);
    setLoading(true);
    setError(null);
    const { data, error: e } = await supabase.from("blended_plans").select("*").eq("class_subject_id", csId).order("plan_date", { ascending: false });
    if (e) setError(e.message);
    setPlans(asRows<Row>(data).map(toPlan));
    setLoading(false);
  }, [csId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Save: id दिइएमा update, नभए insert. त्रुटि सन्देश वा null फर्काउँछ। */
  const save = async (d: BlendedDraft, id: string | null): Promise<string | null> => {
    if (!csId) return "select_class";
    if (!d.title.trim()) return "title_required";
    const payload = {
      unit_id: d.unitId, plan_date: d.planDate, title: d.title.trim(), duration: d.duration, outcomes: d.outcomes,
      pre_teacher: d.preTeacher, pre_student: d.preStudent, pre_materials: d.preMaterials, steps: d.steps,
      post_teacher: d.postTeacher, post_student: d.postStudent, assignment: d.assignment, resources: d.resources,
      assessment: d.assessment, reflection_good: d.reflectionGood, reflection_improve: d.reflectionImprove,
    };
    const res = id
      ? await supabase.from("blended_plans").update(payload).eq("id", id)
      : await supabase.from("blended_plans").insert({ ...payload, class_subject_id: csId, teacher_user_id: useAuthStore.getState().session?.user.id });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const setStatus = async (id: string, status: PlanStatus): Promise<string | null> => {
    const res = await supabase.from("blended_plans").update({ status }).eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (id: string): Promise<string | null> => {
    const res = await supabase.from("blended_plans").delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { plans, loading, error, reload, save, setStatus, remove };
}
