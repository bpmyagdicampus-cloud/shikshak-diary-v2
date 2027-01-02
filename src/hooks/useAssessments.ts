import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

/** मूल्याङ्कन (Records → Student assessment): सूची, विद्यार्थी roster, प्राप्ताङ्क save/load/delete */

export type AssessKind = "assignment" | "class_test" | "quiz" | "project" | "presentation" | "other";

export interface AssessmentRow {
  id: string;
  csId: string;
  date: string;
  kind: AssessKind;
  title: string;
  fullMarks: number;
  markedCount: number;
}

export interface RosterStudent { id: string; code: string; name: string; roll: string }
export interface MarkEntry { marks: string; comment: string }
export interface AssessmentDraft { csId: string; date: string; kind: AssessKind | ""; title: string; fullMarks: number }

export const emptyAssessmentDraft = (csId: string): AssessmentDraft => ({
  csId, date: new Date().toISOString().slice(0, 10), kind: "assignment", title: "", fullMarks: 10,
});

export function useAssessments(csFilter: string, allowedCsIds?: string[]) {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [rows, setRows] = useState<AssessmentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allowedKey = allowedCsIds ? allowedCsIds.join(",") : "";

  const reload = useCallback(async () => {
    if (!userId) return;
    if (allowedCsIds && !csFilter && allowedCsIds.length === 0) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    let q = supabase.from("assessments").select("id,class_subject_id,assessment_date,kind,title,full_marks");
    if (csFilter) {
      q = q.eq("class_subject_id", csFilter);
    } else if (allowedCsIds && allowedCsIds.length > 0) {
      q = q.in("class_subject_id", allowedCsIds);
    } else {
      q = q.eq("teacher_user_id", userId);
    }
    const a = await q.order("assessment_date", { ascending: false });
    if (a.error) {
      setError(a.error.message);
      setLoading(false);
      return;
    }
    const base = asRows<{ id: string; class_subject_id: string; assessment_date: string; kind: AssessKind; title: string; full_marks: number | string }>(a.data);
    const ids = base.map((x) => x.id);
    const counts = new Map<string, number>();
    if (ids.length) {
      const m = await supabase.from("assessment_marks").select("assessment_id").in("assessment_id", ids).not("marks", "is", null);
      asRows<{ assessment_id: string }>(m.data).forEach((x) => counts.set(x.assessment_id, (counts.get(x.assessment_id) ?? 0) + 1));
    }
    setRows(base.map((x) => ({
      id: x.id, csId: x.class_subject_id, date: x.assessment_date, kind: x.kind, title: x.title,
      fullMarks: Number(x.full_marks), markedCount: counts.get(x.id) ?? 0,
    })));
    setLoading(false);
  }, [userId, csFilter, allowedKey]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { rows, loading, error, reload };
}

/** class-subject को कक्षाका सक्रिय विद्यार्थी (section मार्फत) */
export async function loadRoster(csId: string): Promise<RosterStudent[]> {
  const cs = await supabase.from("class_subjects").select("class_id").eq("id", csId).maybeSingle();
  const classId = (cs.data as { class_id: string } | null)?.class_id;
  if (!classId) return [];
  const secs = await supabase.from("sections").select("id").eq("class_id", classId).is("archived_at", null);
  const secIds = asRows<{ id: string }>(secs.data).map((x) => x.id);
  if (!secIds.length) return [];
  const links = await supabase.from("section_students").select("student_id").in("section_id", secIds);
  const ids = [...new Set(asRows<{ student_id: string }>(links.data).map((x) => x.student_id))];
  if (!ids.length) return [];
  const st = await supabase.from("students").select("id,student_code,full_name,roll_no").in("id", ids).eq("is_active", true);
  return asRows<{ id: string; student_code: string; full_name: string; roll_no: string | null }>(st.data)
    .map((s) => ({ id: s.id, code: s.student_code, name: s.full_name, roll: s.roll_no ?? "" }))
    .sort((a, b) => (Number(a.roll) || 9999) - (Number(b.roll) || 9999) || a.name.localeCompare(b.name));
}

export async function loadMarks(assessmentId: string): Promise<Record<string, MarkEntry>> {
  const m = await supabase.from("assessment_marks").select("student_id,marks,comment").eq("assessment_id", assessmentId);
  const out: Record<string, MarkEntry> = {};
  asRows<{ student_id: string; marks: number | string | null; comment: string }>(m.data).forEach((x) => {
    out[x.student_id] = { marks: x.marks === null ? "" : String(x.marks), comment: x.comment };
  });
  return out;
}

/** Save: id नभए insert, भए update; त्यसपछि प्राप्ताङ्क upsert */
export async function saveAssessment(d: AssessmentDraft, id: string | null, marks: Record<string, MarkEntry>): Promise<{ error: string | null; id: string | null }> {
  const payload = { class_subject_id: d.csId, assessment_date: d.date, kind: d.kind, title: d.title.trim(), full_marks: d.fullMarks };
  let aid = id;
  if (id) {
    const u = await supabase.from("assessments").update(payload).eq("id", id);
    if (u.error) return { error: u.error.message, id: null };
  } else {
    const teacher = useAuthStore.getState().session?.user.id;
    const ins = await supabase.from("assessments").insert({ ...payload, teacher_user_id: teacher }).select("id").single();
    if (ins.error) return { error: ins.error.message, id: null };
    aid = (ins.data as { id: string }).id;
  }
  const rows = Object.entries(marks)
    .filter(([, v]) => v.marks !== "" || v.comment.trim() !== "")
    .map(([studentId, v]) => ({
      assessment_id: aid, student_id: studentId, marks: v.marks === "" ? null : Number(v.marks), comment: v.comment.trim(),
    }));
  if (rows.length) {
    const up = await supabase.from("assessment_marks").upsert(rows, { onConflict: "assessment_id,student_id" });
    if (up.error) return { error: up.error.message, id: aid };
  }
  return { error: null, id: aid };
}

export async function removeAssessment(id: string): Promise<string | null> {
  const res = await supabase.from("assessments").delete().eq("id", id);
  return res.error ? res.error.message : null;
}
