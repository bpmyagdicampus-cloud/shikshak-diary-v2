import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

export interface SupervisionRow {
  id: string;
  departmentId: string;
  observedDate: string;
  teacherName: string;
  className: string;
  subjectName: string;
  topic: string;
  duration: string;
  methods: string[];
  materials: string[];
  assessments: string[];
  punctuality: string;
  timePacing: string;
  discipline: string;
  boardWork: string;
  strengths: string;
  suggestions: string;
  overallRating: number | null;
  isActive: boolean;
}

export interface MonthlyReviewRow {
  id: string;
  departmentId: string;
  periodKey: string;
  summary: string;
  challenges: string;
  actionPlan: string;
}

export function useSupervision() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [logs, setLogs] = useState<SupervisionRow[]>([]);
  const [reviews, setReviews] = useState<MonthlyReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) {
      setLogs([]);
      setReviews([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [lRes, rRes] = await Promise.all([
        supabase.from("department_supervisions").select("*").eq("org_id", orgId).order("observed_date", { ascending: false }).limit(200),
        supabase.from("department_monthly_reviews").select("*").eq("org_id", orgId).order("period_key", { ascending: false }).limit(100),
      ]);
      if (lRes.error) throw lRes.error;
      if (rRes.error) throw rRes.error;

      setLogs(
        asRows<{
          id: string; department_id: string; observed_date: string; teacher_name: string;
          class_name: string; subject_name: string; topic: string; duration: string;
          methods: string[]; materials: string[]; assessments: string[];
          punctuality: string; time_pacing: string; discipline: string; board_work: string;
          strengths: string; suggestions: string; overall_rating: number | null;
        }>(lRes.data).map((r) => ({
          id: r.id,
          departmentId: r.department_id,
          observedDate: r.observed_date,
          teacherName: r.teacher_name,
          className: r.class_name,
          subjectName: r.subject_name,
          topic: r.topic,
          duration: r.duration,
          methods: r.methods ?? [],
          materials: r.materials ?? [],
          assessments: r.assessments ?? [],
          punctuality: r.punctuality,
          timePacing: r.time_pacing,
          discipline: r.discipline,
          boardWork: r.board_work,
          strengths: r.strengths,
          suggestions: r.suggestions,
          overallRating: r.overall_rating,
          isActive: (r as { is_active?: boolean }).is_active !== false,
        })),
      );

      setReviews(
        asRows<{
          id: string; department_id: string; period_key: string;
          summary: string; challenges: string; action_plan: string;
        }>(rRes.data).map((r) => ({
          id: r.id,
          departmentId: r.department_id,
          periodKey: r.period_key,
          summary: r.summary,
          challenges: r.challenges,
          actionPlan: r.action_plan,
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addObservation = async (d: Omit<SupervisionRow, "id" | "isActive">): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("department_supervisions").insert({
      org_id: orgId,
      department_id: d.departmentId,
      observer_user_id: userId,
      observed_date: d.observedDate,
      teacher_name: d.teacherName.trim(),
      class_name: d.className.trim(),
      subject_name: d.subjectName.trim(),
      topic: d.topic.trim(),
      duration: d.duration.trim(),
      methods: d.methods,
      materials: d.materials,
      assessments: d.assessments,
      punctuality: d.punctuality,
      time_pacing: d.timePacing,
      discipline: d.discipline,
      board_work: d.boardWork,
      strengths: d.strengths.trim(),
      suggestions: d.suggestions.trim(),
      overall_rating: d.overallRating,
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const removeObservation = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("department_supervisions").delete().eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  const saveMonthlyReview = async (d: Omit<MonthlyReviewRow, "id">): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("department_monthly_reviews").upsert(
      {
        org_id: orgId,
        department_id: d.departmentId,
        period_key: d.periodKey.trim(),
        summary: d.summary.trim(),
        challenges: d.challenges.trim(),
        action_plan: d.actionPlan.trim(),
        updated_by: userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "org_id,department_id,period_key" },
    );
    if (err) return err.message;
    await reload();
    return null;
  };

  return { logs, reviews, loading, error, reload, addObservation, removeObservation, saveMonthlyReview };
}
