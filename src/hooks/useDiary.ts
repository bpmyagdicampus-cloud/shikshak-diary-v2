import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { useAuth } from "../lib/auth";
import { fetchUserTeachingDeptIds } from "../lib/routineScope";
import { adIsoToBs, bsToAdIso } from "../lib/dates";

/* ------------------------------------------------------------------ */
/* नियम (SQL सँग मेल खानुपर्छ)                                          */
/* ------------------------------------------------------------------ */

export const EDIT_WINDOW_DAYS = 7;

/** कक्षा क्रियाकलाप कोड (मासिक प्रतिवेदनको लागि छोटो कोड) */
export const CLASS_ACTIVITIES: { code: string; ne: string; en: string }[] = [
  { code: "L", ne: "लेक्चर", en: "Lecture" },
  { code: "ICT", ne: "ICT / PPT", en: "ICT / PPT" },
  { code: "D", ne: "छलफल", en: "Discussion" },
  { code: "GW", ne: "समूह कार्य", en: "Group work" },
  { code: "P", ne: "प्रस्तुति", en: "Presentation" },
  { code: "Q", ne: "क्विज", en: "Quiz" },
  { code: "OQ", ne: "मौखिक प्रश्न", en: "Oral question" },
  { code: "CW", ne: "कक्षाकार्य", en: "Class work" },
  { code: "Dm", ne: "प्रदर्शन", en: "Demonstration" },
  { code: "PW", ne: "परियोजना कार्य", en: "Project work" },
  { code: "CT", ne: "कक्षा परीक्षा", en: "Class test" },
  { code: "R", ne: "पुनरावलोकन", en: "Revision" },
  { code: "F", ne: "पृष्ठपोषण", en: "Feedback" },
];
export const MAX_LH = 12;

export type NotHeldReason = "Program" | "Exam" | "Student Absent" | "Teacher Absent";

export const NOT_HELD_REASONS: { code: NotHeldReason; ne: string; en: string; allowAttendance: boolean }[] = [
  { code: "Program", ne: "कार्यक्रम (Program)", en: "Program", allowAttendance: true },
  { code: "Exam", ne: "परीक्षा (Exam)", en: "Exam", allowAttendance: true },
  { code: "Student Absent", ne: "विद्यार्थी अनुपस्थित", en: "Student Absent", allowAttendance: false },
  { code: "Teacher Absent", ne: "शिक्षक अनुपस्थित", en: "Teacher Absent", allowAttendance: false },
];

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface BsParts {
  year: number;
  month: number;
  day: number;
}

export interface MyClassSubject {
  id: string;
  classNameNe: string;
  classNameEn: string | null;
  subjectNameNe: string;
  subjectNameEn: string | null;
  totalLh: number;
}

export interface DiaryEntry {
  id: string;
  classSubjectId: string;
  entryDate: string; // AD ISO
  lh: number;
  unit: string;
  topic: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  remarks: string;
  activities: string[];
  specialRemark: string;
  specialInMonthly: boolean;
  methods: string;
  studentActivities: string;
  studentFeedback: string;
  evaluationDone: string;
  sectionId: string | null;
  attendanceTaken: boolean;
}

export interface DiaryDraft {
  classSubjectId: string;
  bs: BsParts;
  lh: number;
  unit: string;
  topic: string;
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  remarks: string;
  activities: string[];
  specialRemark: string;
  specialInMonthly: boolean;
  methods: string;
  studentActivities: string;
  studentFeedback: string;
  evaluationDone: string;
  /* सेक्सन (null = पूरै कक्षा) */
  sectionId: string | null;
  /* हाजिरी लिइयो भए: विद्यार्थी id → उपस्थित? */
  attendance: Record<string, boolean>;
  attendanceTaken: boolean;
  classHeld?: boolean;
  notHeldReason?: NotHeldReason | "";
  notHeldNote?: string;
}

interface CsRow {
  id: string;
  class_id: string;
  subject_id: string;
  teacher_user_id: string | null;
  total_lh: number;
  archived_at: string | null;
}

interface DiaryRow {
  id: string;
  class_subject_id: string;
  entry_date: string;
  lh: number | string;
  unit: string;
  topic: string;
  total_students: number;
  present_count: number;
  absent_count: number;
  remarks: string;
  activities: string[] | null;
  special_remark: string;
  special_in_monthly: boolean;
  section_id: string | null;
  attendance_taken: boolean;
  methods: string;
  student_activities: string;
  student_feedback: string;
  evaluation_done: string;
}

/* ------------------------------------------------------------------ */
/* Date helpers                                                        */
/* ------------------------------------------------------------------ */

const pad = (n: number) => String(n).padStart(2, "0");

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

export function bsFromIso(iso: string): BsParts {
  const [y, m, d] = adIsoToBs(iso).split("-").map(Number);
  return { year: y, month: m, day: d };
}

/** BS मिति वैध हो कि होइन: AD मा बदलेर फेरि BS मा फर्काउँदा उही आउनुपर्छ */
export function isValidBs(p: BsParts): boolean {
  try {
    const iso = bsToAdIso(p.year, p.month, p.day);
    return adIsoToBs(iso) === `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  } catch {
    return false;
  }
}

/** Edit/delete अनुमति: आजदेखि ७ दिनभित्र */
export function isEditable(entryIso: string, today: string = todayIso()): boolean {
  return entryIso <= today && entryIso >= addDaysIso(today, -EDIT_WINDOW_DAYS);
}

/* ------------------------------------------------------------------ */
/* Validation (त्रुटिको सन्देश key मा फर्काउँछ; caller ले tx गर्छ)       */
/* ------------------------------------------------------------------ */

export type DiaryErrorKey =
  | "select_class"
  | "bad_date"
  | "future_date"
  | "outside_window"
  | "bad_lh"
  | "bad_counts"
  | "bad_present";

export function validateDraft(d: DiaryDraft): DiaryErrorKey | null {
  if (!d.classSubjectId) return "select_class";
  if (!isValidBs(d.bs)) return "bad_date";
  const iso = bsToAdIso(d.bs.year, d.bs.month, d.bs.day);
  const today = todayIso();
  if (iso > today) return "future_date";
  if (!isEditable(iso, today)) return "outside_window";
  if (!Number.isFinite(d.lh) || d.lh < 0 || d.lh > MAX_LH) return "bad_lh";
  if (d.totalStudents < 0 || d.presentCount < 0 || d.absentCount < 0) return "bad_counts";
  if (d.presentCount + d.absentCount > d.totalStudents) return "bad_present";
  return null;
}

/* ------------------------------------------------------------------ */
/* Hook: यो campus मा मेरा कक्षा-विषय र डायरी                           */
/* ------------------------------------------------------------------ */

export interface UseDiaryResult {
  classSubjects: MyClassSubject[];
  entries: DiaryEntry[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  saveEntry: (draft: DiaryDraft, editingId: string | null) => Promise<string | null>;
  deleteEntry: (id: string) => Promise<string | null>;
}

export function useDiary(): UseDiaryResult {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const { can, activeMemberships } = useAuth();
  const isFullAdmin = can.campusAdmin || can.superAdmin;

  const [classSubjects, setClassSubjects] = useState<MyClassSubject[]>([]);
  const [entries, setEntries] = useState<DiaryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId || !userId) {
      setClassSubjects([]);
      setEntries([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [csRes, allClsRes, teachingDeptIds] = await Promise.all([
        supabase
          .from("class_subjects")
          .select("id,class_id,subject_id,teacher_user_id,total_lh,archived_at")
          .eq("org_id", orgId)
          .is("archived_at", null),
        supabase
          .from("classes")
          .select("id,name,name_en,department_id")
          .eq("org_id", orgId),
        isFullAdmin
          ? Promise.resolve(new Set<string>())
          : fetchUserTeachingDeptIds(orgId, userId, activeMemberships),
      ]);
      if (csRes.error) throw new Error(csRes.error.message);
      if (allClsRes.error) throw new Error(allClsRes.error.message);

      const clsMap = new Map(
        ((allClsRes.data ?? []) as unknown as { id: string; name: string; name_en: string | null; department_id: string | null }[]).map((c) => [c.id, c])
      );

      const allCs = ((csRes.data ?? []) as unknown) as CsRow[];
      const cs = allCs
        .filter((x) => {
          if (isFullAdmin) return true;
          if (x.teacher_user_id === userId) return true;
          const deptId = clsMap.get(x.class_id)?.department_id;
          return Boolean(deptId && teachingDeptIds.has(deptId));
        })
        .sort((a, b) => {
          const aMine = a.teacher_user_id === userId ? 0 : 1;
          const bMine = b.teacher_user_id === userId ? 0 : 1;
          return aMine - bMine;
        });

      if (!cs.length) {
        setClassSubjects([]);
        setEntries([]);
        return;
      }

      const subjIds = [...new Set(cs.map((x) => x.subject_id))];
      const subRes = await supabase.from("subjects").select("id,name,name_en").in("id", subjIds);
      if (subRes.error) throw new Error(subRes.error.message);
      const subMap = new Map(
        ((subRes.data ?? []) as unknown as { id: string; name: string; name_en: string | null }[]).map((s) => [s.id, s])
      );

      setClassSubjects(
        cs.map((x) => {
          const c = clsMap.get(x.class_id);
          const s = subMap.get(x.subject_id);
          return {
            id: x.id,
            classNameNe: c?.name ?? "—",
            classNameEn: c?.name_en ?? null,
            subjectNameNe: s?.name ?? "—",
            subjectNameEn: s?.name_en ?? null,
            totalLh: x.total_lh,
          };
        })
      );

      const allowedCsIds = cs.map((x) => x.id);
      const dRes = await supabase
        .from("diary_entries")
        .select("id,class_subject_id,entry_date,lh,unit,topic,total_students,present_count,absent_count,remarks,activities,special_remark,special_in_monthly,methods,student_activities,student_feedback,evaluation_done,section_id,attendance_taken")
        .eq("org_id", orgId)
        .in("class_subject_id", allowedCsIds)
        .order("entry_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(300);
      if (dRes.error) throw new Error(dRes.error.message);
      setEntries(
        (((dRes.data ?? []) as unknown) as DiaryRow[]).map((r) => ({
          id: r.id,
          classSubjectId: r.class_subject_id,
          entryDate: r.entry_date,
          lh: Number(r.lh),
          unit: r.unit,
          topic: r.topic,
          totalStudents: r.total_students,
          presentCount: r.present_count,
          absentCount: r.absent_count,
          remarks: r.remarks,
          activities: r.activities ?? [],
          specialRemark: r.special_remark,
          specialInMonthly: r.special_in_monthly,
          sectionId: r.section_id ?? null,
          attendanceTaken: r.attendance_taken ?? false,
          methods: r.methods,
          studentActivities: r.student_activities,
          studentFeedback: r.student_feedback,
          evaluationDone: r.evaluation_done,
        }))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [orgId, userId, isFullAdmin, activeMemberships]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const saveEntry = useCallback(
    async (draft: DiaryDraft, editingId: string | null): Promise<string | null> => {
      const key = validateDraft(draft);
      if (key) return key;
      const row = {
        class_subject_id: draft.classSubjectId,
        entry_date: bsToAdIso(draft.bs.year, draft.bs.month, draft.bs.day),
        lh: draft.lh,
        unit: draft.unit.trim(),
        topic: draft.topic.trim(),
        total_students: draft.totalStudents,
        present_count: draft.presentCount,
        absent_count: draft.absentCount,
        remarks: draft.remarks.trim(),
        activities: draft.activities,
        special_remark: draft.specialRemark.trim(),
        special_in_monthly: draft.specialInMonthly,
        methods: draft.methods.trim(),
        student_activities: draft.studentActivities.trim(),
        student_feedback: draft.studentFeedback.trim(),
        evaluation_done: draft.evaluationDone.trim(),
        section_id: draft.sectionId,
        attendance_taken: draft.attendanceTaken,
      };
      const res = editingId
        ? await supabase.from("diary_entries").update(row).eq("id", editingId).select("id").single()
        : await supabase.from("diary_entries").insert({ ...row, teacher_user_id: userId }).select("id").single();
      if (res.error) return res.error.message;
      const entryId = (res.data as { id: string }).id;
      // हाजिरी: लिइयो भए विद्यार्थी-स्तरको रेकर्ड बदल्ने; नलिइए पुरानो रेकर्ड हटाउने
      const del = await supabase.from("diary_attendance").delete().eq("diary_entry_id", entryId);
      if (del.error) return del.error.message;
      if (draft.attendanceTaken) {
        const rows = Object.entries(draft.attendance).map(([studentId, present]) => ({ diary_entry_id: entryId, student_id: studentId, present }));
        if (rows.length) {
          const ins = await supabase.from("diary_attendance").insert(rows);
          if (ins.error) return ins.error.message;
        }
      }
      await reload();
      return null;
    },
    [userId, reload]
  );

  const deleteEntry = useCallback(
    async (id: string): Promise<string | null> => {
      const res = await supabase.from("diary_entries").delete().eq("id", id);
      if (res.error) return res.error.message;
      await reload();
      return null;
    },
    [reload]
  );

  return { classSubjects, entries, loading, error, reload, saveEntry, deleteEntry };
}

/** Edit मोडका लागि: प्रविष्टिको विद्यार्थी-स्तरको उपस्थिति */
export async function loadEntryAttendance(entryId: string): Promise<Record<string, boolean>> {
  const res = await supabase.from("diary_attendance").select("student_id,present").eq("diary_entry_id", entryId);
  const out: Record<string, boolean> = {};
  ((res.data ?? []) as { student_id: string; present: boolean }[]).forEach((r) => {
    out[r.student_id] = r.present;
  });
  return out;
}
