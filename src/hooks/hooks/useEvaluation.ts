import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { asRows } from "../lib/crud";
import { loadDiaryRoster, type DiaryRosterStudent } from "./useDiaryRoster";
import { attendancePart, markPart, total, round1, validateWeights, type AssessmentWithMarks, type AttendanceSession, type PartDef } from "../lib/evaluation";

/** आन्तरिक मूल्याङ्कन: योजना (भार) लोड/सेभ, र विद्यार्थी अनुसार अंक गणना/पठाउने */

export interface SchemePart extends PartDef { }
export interface Scheme { id: string | null; fullMarks: number; parts: SchemePart[] }

export interface ReportRow {
  studentId: string;
  code: string;
  name: string;
  roll: string;
  parts: Record<string, number | null>;
  total: number;
}

export function useEvaluation(csId: string | null) {
  const [scheme, setScheme] = useState<Scheme>({ id: null, fullMarks: 40, parts: [] });
  const [roster, setRoster] = useState<DiaryRosterStudent[]>([]);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!csId) return;
    setLoading(true);
    setError(null);
    try {
      const sc = await supabase.from("evaluation_schemes").select("id,full_marks").eq("class_subject_id", csId).maybeSingle();
      const sch = sc.data as { id: string; full_marks: number | string } | null;
      let parts: SchemePart[] = [];
      if (sch) {
        const p = await supabase.from("evaluation_parts").select("type_code,weight,sort_order").eq("scheme_id", sch.id).order("sort_order");
        parts = asRows<{ type_code: string; weight: number | string }>(p.data).map((x) => ({ typeCode: x.type_code, weight: Number(x.weight) }));
      }
      setScheme({ id: sch?.id ?? null, fullMarks: sch ? Number(sch.full_marks) : 40, parts });

      const ros = await loadDiaryRoster(csId, null);
      setRoster(ros);

      // मूल्याङ्कन र प्राप्ताङ्क
      const as = await supabase.from("assessments").select("id,kind,full_marks").eq("class_subject_id", csId);
      const aRows = asRows<{ id: string; kind: string; full_marks: number | string }>(as.data);
      const marksRes = aRows.length
        ? await supabase.from("assessment_marks").select("assessment_id,student_id,marks").in("assessment_id", aRows.map((a) => a.id)).not("marks", "is", null)
        : { data: [], error: null };
      const markRows = asRows<{ assessment_id: string; student_id: string; marks: number | string }>(marksRes.data);
      const assessments: AssessmentWithMarks[] = aRows.map((a) => {
        const marks: Record<string, number> = {};
        markRows.filter((m) => m.assessment_id === a.id).forEach((m) => { marks[m.student_id] = Number(m.marks); });
        return { typeCode: a.kind, fullMarks: Number(a.full_marks), marks };
      });

      // हाजिरी: हाजिरी लिइएका सत्र र विद्यार्थी अनुसार उपस्थिति
      const ents = await supabase.from("diary_entries").select("id").eq("class_subject_id", csId).eq("attendance_taken", true);
      const entIds = asRows<{ id: string }>(ents.data).map((e) => e.id);
      const attRes = entIds.length ? await supabase.from("diary_attendance").select("diary_entry_id,student_id,present").in("diary_entry_id", entIds) : { data: [], error: null };
      const sessions: AttendanceSession[] = asRows<{ diary_entry_id: string; student_id: string; present: boolean }>(attRes.data).map((r) => ({ entryId: r.diary_entry_id, studentId: r.student_id, present: r.present }));

      const built: ReportRow[] = ros.map((s) => {
        const partVals: Record<string, number | null> = {};
        parts.forEach((p) => {
          partVals[p.typeCode] = p.typeCode === "attendance"
            ? attendancePart(s.id, sessions, p.weight)
            : markPart(s.id, p.typeCode, assessments, p.weight);
        });
        return { studentId: s.id, code: s.code, name: s.name, roll: s.roll, parts: partVals, total: total(partVals) };
      });
      setRows(built);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [csId]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveScheme = async (fullMarks: number, parts: SchemePart[]): Promise<string | null> => {
    if (!csId) return "no_cs";
    const err = validateWeights(parts, fullMarks);
    if (err) return err;
    const cs = await supabase.from("class_subjects").select("org_id").eq("id", csId).maybeSingle();
    const orgId = (cs.data as { org_id: string } | null)?.org_id;
    const up = await supabase.from("evaluation_schemes").upsert({ class_subject_id: csId, org_id: orgId, full_marks: fullMarks, updated_at: new Date().toISOString() }, { onConflict: "class_subject_id" }).select("id").single();
    if (up.error) return up.error.message;
    const schemeId = (up.data as { id: string }).id;
    const del = await supabase.from("evaluation_parts").delete().eq("scheme_id", schemeId);
    if (del.error) return del.error.message;
    const ins = await supabase.from("evaluation_parts").insert(parts.map((p, i) => ({ scheme_id: schemeId, type_code: p.typeCode, weight: p.weight, sort_order: i })));
    if (ins.error) return ins.error.message;
    await load();
    return null;
  };

  /** अंक पठाउनुहोस्: विद्यार्थी अनुसार snapshot */
  const submit = async (): Promise<string | null> => {
    if (!csId || rows.length === 0) return "no_rows";
    const cs = await supabase.from("class_subjects").select("org_id").eq("id", csId).maybeSingle();
    const orgId = (cs.data as { org_id: string } | null)?.org_id;
    const payload = rows.map((r) => ({
      org_id: orgId, class_subject_id: csId, student_id: r.studentId, full_marks: scheme.fullMarks,
      total: round1(r.total), breakdown: r.parts, submitted_at: new Date().toISOString(),
    }));
    const res = await supabase.from("internal_evaluations").upsert(payload, { onConflict: "class_subject_id,student_id" });
    return res.error ? res.error.message : null;
  };

  return { scheme, roster, rows, loading, error, reload: load, saveScheme, submit };
}
