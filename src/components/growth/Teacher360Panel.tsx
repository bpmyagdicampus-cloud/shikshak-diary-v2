import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FileText,
  GraduationCap,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { todayIso } from "../../lib/calendarDays";
import { displayDate, toNepaliDigits } from "../../lib/dates";
import { downloadWord, printOrPdf, type ExportTable } from "../../lib/exporters";
import { useT } from "../../lib/i18n";
import { ReportLetterhead, ReportSignatures, useReportOrg } from "../reports/ReportLetterhead";

interface EvalState {
  selfScore: number;
  studentScore: number;
  studentResponseCount: number;
  peerScore: number;
  hodScore: number;
  diaryCpdScore: number;
  examScore: number;
  wSelf: number;
  wStudent: number;
  wPeer: number;
  wHod: number;
  wDiaryCpd: number;
  wExam: number;
  examPassPct: number;
  examAvgScore: number;
  highAttPassPct: number;
  subjectSummary: string;
  actionPlan: string;
  hodRemarks: string;
  status: "draft" | "submitted" | "verified";
}

const DEFAULT_STATE: EvalState = {
  selfScore: 0,
  studentScore: 0,
  studentResponseCount: 0,
  peerScore: 0,
  hodScore: 0,
  diaryCpdScore: 0,
  examScore: 0,
  wSelf: 10,
  wStudent: 20,
  wPeer: 15,
  wHod: 20,
  wDiaryCpd: 20,
  wExam: 15,
  examPassPct: 0,
  examAvgScore: 0,
  highAttPassPct: 0,
  subjectSummary: "",
  actionPlan: "",
  hodRemarks: "",
  status: "draft",
};

interface TeacherOpt {
  id: string;
  name: string;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));

/**
 * 6-Dimension Transparent 360° Teacher Evaluation (v46):
 * Fixed ReportLetterhead/ReportSignatures props crash, unified Students UI & spacing,
 * dirty tracking with amber confirmation dialog on reset.
 */
export default function Teacher360Panel() {
  const { tx, lang, pick } = useT();
  const isNe = lang === "ne";
  const { can, profile } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const myUserId = useAuthStore((s) => s.session?.user.id ?? "");
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const org = useReportOrg();

  const isReviewer = can.campusAdmin || can.deptHead || can.superAdmin;
  const [yearLabel, setYearLabel] = useState("2083/84");
  const [teachers, setTeachers] = useState<TeacherOpt[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState(myUserId);
  const [ev, setEv] = useState<EvalState>(DEFAULT_STATE);
  const [baseline, setBaseline] = useState<string>(JSON.stringify(DEFAULT_STATE));
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sqlMissing, setSqlMissing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const fmtNum = (n: number | string) => (isNe ? toNepaliDigits(String(n)) : String(n));
  const isDirty = JSON.stringify(ev) !== baseline;

  useEffect(() => {
    if (!selectedTeacherId && myUserId) setSelectedTeacherId(myUserId);
  }, [selectedTeacherId, myUserId]);

  useEffect(() => {
    if (!orgId) return;
    if (!isReviewer) {
      if (myUserId) setTeachers([{ id: myUserId, name: profile?.full_name || profile?.email || "Me" }]);
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const mRes = await supabase
          .from("memberships")
          .select("user_id,profiles(full_name)")
          .eq("org_id", orgId)
          .eq("is_active", true)
          .in("role", ["teacher", "department_head", "campus_admin"]);
        if (!alive || mRes.error) return;
        type RawM = { user_id: string; profiles: { full_name: string } | { full_name: string }[] | null };
        const list = asRows<RawM>(mRes.data)
          .map((r) => {
            const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
            return { id: r.user_id, name: p?.full_name || "Teacher" };
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        setTeachers(list);
        if (list.length > 0 && !list.some((t) => t.id === selectedTeacherId)) {
          setSelectedTeacherId(list[0].id);
        }
      } catch {
        /* ignore safely */
      }
    })();
    return () => { alive = false; };
  }, [orgId, isReviewer, myUserId, profile, selectedTeacherId]);

  const loadData = useCallback(async () => {
    if (!orgId || !selectedTeacherId) return;
    setLoading(true);
    try {
      const savedRes = await supabase
        .from("teacher_360_evaluations")
        .select("*")
        .eq("org_id", orgId)
        .eq("teacher_user_id", selectedTeacherId)
        .eq("academic_year_label", yearLabel)
        .maybeSingle();

      if (savedRes.error) {
        setSqlMissing(true);
      } else {
        setSqlMissing(false);
      }

      const [cpdRes, diaryRes] = await Promise.all([
        supabase
          .from("teacher_cpd_records")
          .select("category,hours_or_credits,score")
          .eq("org_id", orgId)
          .eq("user_id", selectedTeacherId),
        supabase
          .from("diary_entries")
          .select("id")
          .eq("org_id", orgId)
          .eq("teacher_user_id", selectedTeacherId)
          .limit(120),
      ]);

      const cpdRows = cpdRes.error ? [] : asRows<{ category: string; hours_or_credits: number; score: number | null }>(cpdRes.data);
      const latestSelf = cpdRows.find((r) => r.category === "self_eval" && r.score != null)?.score ?? 0;
      const cpdHours = cpdRows.filter((r) => r.category !== "self_eval").reduce((sum, r) => sum + Number(r.hours_or_credits || 0), 0);
      const diaryCount = diaryRes.error ? 0 : asRows<{ id: string }>(diaryRes.data).length;
      const suggestedDiaryCpd = clamp(Math.round(Math.min(50, diaryCount * 1.2) + Math.min(50, cpdHours * 2)));

      let nextState: EvalState;
      if (savedRes.data && !savedRes.error) {
        const d = savedRes.data as Record<string, unknown>;
        nextState = {
          selfScore: Number(d.self_score ?? latestSelf ?? 0),
          studentScore: Number(d.student_score ?? 0),
          studentResponseCount: Number(d.student_response_count ?? 0),
          peerScore: Number(d.peer_score ?? 0),
          hodScore: Number(d.hod_score ?? 0),
          diaryCpdScore: Number(d.diary_cpd_score ?? suggestedDiaryCpd),
          examScore: Number(d.exam_score ?? 0),
          wSelf: Number(d.w_self ?? 10),
          wStudent: Number(d.w_student ?? 20),
          wPeer: Number(d.w_peer ?? 15),
          wHod: Number(d.w_hod ?? 20),
          wDiaryCpd: Number(d.w_diary_cpd ?? 20),
          wExam: Number(d.w_exam ?? 15),
          examPassPct: Number(d.exam_pass_pct ?? 0),
          examAvgScore: Number(d.exam_avg_score ?? 0),
          highAttPassPct: Number(d.high_attendance_pass_pct ?? 0),
          subjectSummary: String(d.subject_summary ?? ""),
          actionPlan: String(d.action_plan ?? ""),
          hodRemarks: String(d.hod_remarks ?? ""),
          status: (d.status as EvalState["status"]) ?? "draft",
        };
      } else {
        nextState = {
          ...DEFAULT_STATE,
          selfScore: clamp(Number(latestSelf || 0)),
          diaryCpdScore: suggestedDiaryCpd,
        };
      }
      setEv(nextState);
      setBaseline(JSON.stringify(nextState));
    } catch {
      setSqlMissing(true);
    } finally {
      setLoading(false);
    }
  }, [orgId, selectedTeacherId, yearLabel]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const totalWeight = useMemo(
    () => ev.wSelf + ev.wStudent + ev.wPeer + ev.wHod + ev.wDiaryCpd + ev.wExam,
    [ev],
  );

  const computedExamScore = useMemo(() => {
    if (ev.examPassPct <= 0 && ev.examAvgScore <= 0 && ev.highAttPassPct <= 0) return ev.examScore;
    return Math.round((ev.examPassPct * 0.4 + ev.examAvgScore * 0.3 + ev.highAttPassPct * 0.3) * 10) / 10;
  }, [ev.examPassPct, ev.examAvgScore, ev.highAttPassPct, ev.examScore]);

  const effectiveExamScore = ev.examPassPct > 0 || ev.examAvgScore > 0 || ev.highAttPassPct > 0 ? computedExamScore : ev.examScore;

  const weightedTotal = useMemo(() => {
    if (totalWeight <= 0) return 0;
    const sum =
      ev.selfScore * ev.wSelf +
      ev.studentScore * ev.wStudent +
      ev.peerScore * ev.wPeer +
      ev.hodScore * ev.wHod +
      ev.diaryCpdScore * ev.wDiaryCpd +
      effectiveExamScore * ev.wExam;
    return Math.round((sum / totalWeight) * 10) / 10;
  }, [ev, effectiveExamScore, totalWeight]);

  const selectedTeacherName = teachers.find((t) => t.id === selectedTeacherId)?.name ?? (profile?.full_name || "Teacher");

  const save = async (nextStatus?: EvalState["status"]) => {
    if (!orgId || !selectedTeacherId) return;
    if (Math.abs(totalWeight - 100) > 0.1) {
      toast.error(tx(`कुल भार १००% हुनुपर्छ (अहिले ${totalWeight}%)।`, `Weights must sum to 100% (currently ${totalWeight}%).`));
      return;
    }
    setBusy(true);
    try {
      const payload = {
        org_id: orgId,
        teacher_user_id: selectedTeacherId,
        teacher_name: selectedTeacherName,
        academic_year_label: yearLabel,
        self_score: clamp(ev.selfScore),
        student_score: clamp(ev.studentScore),
        student_response_count: Math.max(0, Math.round(ev.studentResponseCount)),
        peer_score: clamp(ev.peerScore),
        hod_score: clamp(ev.hodScore),
        diary_cpd_score: clamp(ev.diaryCpdScore),
        exam_score: clamp(effectiveExamScore),
        w_self: ev.wSelf,
        w_student: ev.wStudent,
        w_peer: ev.wPeer,
        w_hod: ev.wHod,
        w_diary_cpd: ev.wDiaryCpd,
        w_exam: ev.wExam,
        exam_pass_pct: clamp(ev.examPassPct),
        exam_avg_score: clamp(ev.examAvgScore),
        high_attendance_pass_pct: clamp(ev.highAttPassPct),
        subject_summary: ev.subjectSummary.trim(),
        action_plan: ev.actionPlan.trim(),
        hod_remarks: ev.hodRemarks.trim(),
        status: nextStatus ?? ev.status,
        updated_at: new Date().toISOString(),
      };
      const res = await supabase
        .from("teacher_360_evaluations")
        .upsert(payload, { onConflict: "org_id,teacher_user_id,academic_year_label" });
      if (res.error) throw new Error(res.error.message);
      const updated = { ...ev, examScore: effectiveExamScore, status: nextStatus ?? ev.status };
      setEv(updated);
      setBaseline(JSON.stringify(updated));
      toast.success(tx("३६०° मूल्याङ्कन सफलतापूर्वक सेभ भयो।", "360° evaluation saved successfully."));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tx("सेभ गर्न सकिएन।", "Save failed."));
    } finally {
      setBusy(false);
    }
  };

  const dims = [
    { key: "self", label: tx("१. स्व-मूल्याङ्कन (Self)", "1. Self-Evaluation"), score: ev.selfScore, weight: ev.wSelf, color: "bg-blue-600" },
    { key: "student", label: tx("२. विद्यार्थी प्रतिक्रिया (SQC)", "2. Student / SQC Feedback"), score: ev.studentScore, weight: ev.wStudent, color: "bg-indigo-600" },
    { key: "peer", label: tx("३. सहकर्मी अवलोकन (Peer)", "3. Peer Observation"), score: ev.peerScore, weight: ev.wPeer, color: "bg-violet-600" },
    { key: "hod", label: tx("४. विभागीय प्रमुख / प्रशासन", "4. HOD / Admin Review"), score: ev.hodScore, weight: ev.wHod, color: "bg-emerald-600" },
    { key: "diary", label: tx("५. शिक्षण नियमितता र CPD", "5. Diary & CPD Evidence"), score: ev.diaryCpdScore, weight: ev.wDiaryCpd, color: "bg-amber-500" },
    { key: "exam", label: tx("६. विषयको परीक्षा नतिजा", "6. Subject Exam Outcome"), score: effectiveExamScore, weight: ev.wExam, color: "bg-rose-500" },
  ];

  const campusName = org ? pick(org.name, org.name_en) : "";
  const campusAddress = org ? pick(org.address ?? "", org.address_en) : "";

  const exportTable: ExportTable = {
    title: tx(`३६०° शिक्षक मूल्याङ्कन — ${selectedTeacherName} (${yearLabel})`, `360° Teacher Evaluation — ${selectedTeacherName} (${yearLabel})`),
    campus: campusName,
    campusAddress,
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    lang,
    meta: [
      [tx("शिक्षकको नाम", "Teacher Name"), selectedTeacherName],
      [tx("शैक्षिक वर्ष", "Academic Year"), yearLabel],
      [tx("कुल ३६०° अङ्क", "Overall 360° Score"), `${fmtNum(weightedTotal)}%`],
      [tx("प्रतिवेदन मिति", "Report Date"), displayDate(todayIso(), datePref)],
    ],
    headers: [tx("आयाम", "Dimension"), tx("भार (%)", "Weight (%)"), tx("प्राप्ताङ्क (/१००)", "Score (/100)"), tx("भारित अङ्क", "Weighted")],
    rows: [
      ...dims.map((d) => [d.label, fmtNum(d.weight), fmtNum(d.score), fmtNum(Math.round(((d.score * d.weight) / 100) * 10) / 10)]),
      [tx("कुल भारित अङ्क", "Total Composite Score"), fmtNum(totalWeight), "—", fmtNum(weightedTotal)],
    ],
    signatures: [
      { role: tx("शिक्षकको दस्तखत", "Teacher Signature"), name: selectedTeacherName },
      { role: tx("विभागीय प्रमुख", "Head of Department"), name: "" },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
  };

  return (
    <div className="space-y-4">
      {/* Official Print Header (uses exact ReportLetterhead props) */}
      <div className="hidden print:block">
        <ReportLetterhead
          campusName={campusName}
          campusAddress={campusAddress || undefined}
          campusPhone={org?.phone ?? undefined}
          campusEmail={org?.email ?? undefined}
          campusWebsite={org?.website ?? undefined}
          campusLogo={org?.logo_url ?? undefined}
          title={tx("शिक्षकको ३६०° कार्यसम्पादन मूल्याङ्कन प्रतिवेदन", "360° Teacher Performance Evaluation Report")}
          metaLine={`${selectedTeacherName} · ${yearLabel}`}
        />
      </div>

      {/* Controls Toolbar (Students uniform style) */}
      <div className="card print:hidden flex flex-wrap items-end justify-between gap-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          {isReviewer && teachers.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शिक्षक छान्नुहोस्", "Select Teacher")}</label>
              <select className="field h-9 min-w-[210px] text-sm" value={selectedTeacherId} onChange={(e) => setSelectedTeacherId(e.target.value)}>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शैक्षिक वर्ष", "Academic Year")}</label>
            <input className="field h-9 w-32 text-sm" value={yearLabel} onChange={(e) => setYearLabel(e.target.value)} />
          </div>
          <button type="button" onClick={() => void loadData()} disabled={loading} className="btn-ghost btn-sm h-9 whitespace-nowrap">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            {tx("ताजा गर्नुहोस्", "Refresh")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`badge ${ev.status === "verified" ? "badge-success" : ev.status === "submitted" ? "badge-warning" : "badge-neutral"}`}>
            {ev.status === "verified" ? tx("प्रमाणित", "Verified") : ev.status === "submitted" ? tx("पठाइएको", "Submitted") : tx("मस्यौदा", "Draft")}
          </span>
          <button type="button" onClick={() => downloadWord(exportTable, `teacher-360-${yearLabel}`)} className="btn-ghost btn-sm h-9 whitespace-nowrap">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Word
          </button>
          <button type="button" onClick={() => printOrPdf(exportTable)} className="btn-ghost btn-sm h-9 whitespace-nowrap">
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      {sqlMissing && (
        <div className="print:hidden rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
          {tx("नोट: ३६०° मूल्याङ्कन डेटाबेसमा सेभ गर्न Supabase SQL Editor मा 20261223000021_v45_teacher_360_evaluation.sql एकपटक चलाउनुहोस्।", "Note: Run 20261223000021_v45_teacher_360_evaluation.sql in Supabase SQL Editor once to enable saving.")}
        </div>
      )}

      {/* Composite Score KPI + Visual Bars */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <div className="card flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-white p-5 text-center dark:from-indigo-950/40 dark:to-slate-900">
          <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">
            <Award className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="text-4xl font-extrabold text-blue-700 num dark:text-indigo-300">{fmtNum(weightedTotal)}%</div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">{tx("कुल ३६०° मूल्याङ्कन अङ्क", "Overall 360° Score")}</div>
          <div className="mt-3 text-xs text-slate-600 dark:text-slate-300">
            {tx("स्व-मूल्याङ्कन:", "Self:")} <b>{fmtNum(ev.selfScore)}%</b> · {tx("अन्तर:", "Gap:")}{" "}
            <b className={ev.selfScore - weightedTotal > 10 ? "text-amber-600" : "text-emerald-600"}>
              {fmtNum(Math.round((weightedTotal - ev.selfScore) * 10) / 10)}%
            </b>
          </div>
          <div className={`mt-2 text-[11px] font-semibold ${Math.abs(totalWeight - 100) > 0.1 ? "text-rose-600" : "text-slate-500"}`}>
            {tx(`कुल भार: ${totalWeight}%`, `Total weight: ${totalWeight}%`)}
          </div>
        </div>

        <div className="card space-y-3 p-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
            <TrendingUp className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{tx("६-आयाम पारदर्शी तुलना", "6-Dimension Transparent Breakdown")}</h3>
          </div>
          <div className="space-y-3">
            {dims.map((d) => (
              <div key={d.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {d.label} <span className="text-slate-400">({fmtNum(d.weight)}%)</span>
                  </span>
                  <span className="font-bold text-slate-900 num dark:text-slate-100">{fmtNum(d.score)} / {fmtNum(100)}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className={`h-full rounded-full transition-all ${d.color}`} style={{ width: `${clamp(d.score)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scores & Weights Editor Grid (Students Card Modal Standard) */}
      <div className="overflow-hidden rounded-xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white shadow-sm dark:border-slate-700 dark:border-t-indigo-500 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{tx("आयाम अनुसार अङ्क र भार (निष्पक्षता मापदण्ड)", "Scores & Configurable Weights")}</h3>
          </div>
          {isDirty && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
              {tx("सेभ नगरिएका परिवर्तन", "Unsaved changes")}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{tx("१. स्व-मूल्याङ्कन (Self)", "1. Self-Evaluation")}</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("अङ्क (/१००)", "Score (/100)")}<input type="number" min={0} max={100} className="field mt-1 h-9 text-sm" value={ev.selfScore} onChange={(e) => setEv((p) => ({ ...p, selfScore: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("भार (%)", "Weight (%)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.wSelf} onChange={(e) => setEv((p) => ({ ...p, wSelf: clamp(Number(e.target.value)) }))} /></label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100">
              <span>{tx("२. विद्यार्थी / SQC", "2. Students / SQC")}</span>
              <span className="text-[11px] font-medium text-slate-500">{tx(`नमुना: ${ev.studentResponseCount}`, `n=${ev.studentResponseCount}`)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("अङ्क", "Score")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.studentScore} onChange={(e) => setEv((p) => ({ ...p, studentScore: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("सङ्ख्या", "Count")}<input type="number" min={0} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.studentResponseCount} onChange={(e) => setEv((p) => ({ ...p, studentResponseCount: Number(e.target.value) || 0 }))} /></label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("भार %", "Wt %")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.wStudent} onChange={(e) => setEv((p) => ({ ...p, wStudent: clamp(Number(e.target.value)) }))} /></label>
            </div>
            {ev.studentResponseCount > 0 && ev.studentResponseCount < 5 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">{tx("निष्पक्षताका लागि कम्तिमा ५ जना विद्यार्थीको प्रतिक्रिया आवश्यक छ।", "At least 5 anonymous student responses recommended for fairness.")}</p>
            )}
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{tx("३. सहकर्मी अवलोकन (Peer)", "3. Peer Observation")}</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("अङ्क (/१००)", "Score (/100)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.peerScore} onChange={(e) => setEv((p) => ({ ...p, peerScore: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("भार (%)", "Weight (%)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.wPeer} onChange={(e) => setEv((p) => ({ ...p, wPeer: clamp(Number(e.target.value)) }))} /></label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{tx("४. विभागीय प्रमुख / प्रशासन", "4. HOD / Admin Review")}</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("अङ्क (/१००)", "Score (/100)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.hodScore} onChange={(e) => setEv((p) => ({ ...p, hodScore: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("भार (%)", "Weight (%)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.wHod} onChange={(e) => setEv((p) => ({ ...p, wHod: clamp(Number(e.target.value)) }))} /></label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100">{tx("५. शिक्षण नियमितता र CPD", "5. Diary & CPD Evidence")}</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("अङ्क (/१००)", "Score (/100)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.diaryCpdScore} onChange={(e) => setEv((p) => ({ ...p, diaryCpdScore: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("भार (%)", "Weight (%)")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.wDiaryCpd} onChange={(e) => setEv((p) => ({ ...p, wDiaryCpd: clamp(Number(e.target.value)) }))} /></label>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 dark:border-rose-900/50 dark:bg-rose-950/20">
            <div className="flex items-center justify-between text-xs font-bold text-rose-800 dark:text-rose-200">
              <span className="inline-flex items-center gap-1"><GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />{tx("६. परीक्षा नतिजा (सन्दर्भसहित)", "6. Exam Outcome (Fairness)")}</span>
              <span className="num">{fmtNum(effectiveExamScore)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{tx("पास %", "Pass %")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.examPassPct} onChange={(e) => setEv((p) => ({ ...p, examPassPct: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{tx("औसत %", "Avg %")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.examAvgScore} onChange={(e) => setEv((p) => ({ ...p, examAvgScore: clamp(Number(e.target.value)) }))} /></label>
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">{tx("७५%+ पास", "Att ≥75%")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field mt-1 h-9 text-sm" value={ev.highAttPassPct} onChange={(e) => setEv((p) => ({ ...p, highAttPassPct: clamp(Number(e.target.value)) }))} /></label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input disabled={!isReviewer} className="field h-9 text-xs" placeholder={tx("विषय सारांश (जस्तै: Tax 224)", "Subjects (e.g. Tax 224)")} value={ev.subjectSummary} onChange={(e) => setEv((p) => ({ ...p, subjectSummary: e.target.value }))} />
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">{tx("भार %", "Wt %")}<input type="number" min={0} max={100} disabled={!isReviewer} className="field h-9 text-sm" value={ev.wExam} onChange={(e) => setEv((p) => ({ ...p, wExam: clamp(Number(e.target.value)) }))} /></label>
            </div>
          </div>
        </div>

        {/* Action Plan & HOD Feedback */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 p-4 sm:p-5 md:grid-cols-2 dark:border-slate-800">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-100">{tx("शिक्षकको अर्को सेमेस्टर सुधार योजना (Action Plan)", "Teacher Next-Semester Action Plan")}</label>
            <textarea className="field min-h-[96px] text-sm" placeholder={tx("सुधार गर्नुपर्ने क्षेत्र र आगामी योजना लेख्नुहोस्...", "Write concrete goals and improvement plan...")} value={ev.actionPlan} onChange={(e) => setEv((p) => ({ ...p, actionPlan: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-100">{tx("विभागीय प्रमुख / प्रशासनको टिप्पणी", "HOD / Admin Feedback")}</label>
            <textarea className="field min-h-[96px] text-sm" disabled={!isReviewer} placeholder={tx("सकारात्मक पक्ष र सुझावहरू...", "Strengths and constructive recommendations...")} value={ev.hodRemarks} onChange={(e) => setEv((p) => ({ ...p, hodRemarks: e.target.value }))} />
          </div>
        </div>

        {/* Fixed Footer Bar matching Students RecordModal */}
        <div className="print:hidden flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 sm:px-5 dark:border-slate-700 dark:bg-slate-900">
          {isDirty && (
            <button type="button" onClick={() => setConfirmReset(true)} disabled={busy} className="btn-ghost btn-sm h-9 whitespace-nowrap">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("रद्द गर्नुहोस्", "Cancel")}
            </button>
          )}
          <button type="button" onClick={() => void save("draft")} disabled={busy} className="btn-ghost btn-sm h-9 whitespace-nowrap">
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("मस्यौदा सेभ", "Save Draft")}
          </button>
          {!isReviewer && (
            <button type="button" onClick={() => void save("submitted")} disabled={busy} className="btn btn-sm h-9 whitespace-nowrap">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("समीक्षाका लागि पठाउने", "Submit for Review")}
            </button>
          )}
          {isReviewer && (
            <button type="button" onClick={() => void save("verified")} disabled={busy} className="btn btn-sm h-9 whitespace-nowrap">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("प्रमाणित गरी सेभ गर्ने", "Verify & Save")}
            </button>
          )}
        </div>
      </div>

      {/* Amber Discard Changes Confirmation Dialog */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]" role="dialog" aria-modal="true">
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="bg-amber-500 px-5 py-3 text-white">
              <h3 className="text-base font-bold">{tx("परिवर्तन रद्द गर्ने", "Discard Changes")}</h3>
            </div>
            <div className="flex items-start gap-3.5 px-5 py-5">
              <AlertTriangle className="mt-0.5 h-8 w-8 shrink-0 text-amber-500" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {tx("के तपाईं सेभ नगरिएका परिवर्तनहरू रद्द गर्न निश्चित हुनुहुन्छ?", "Are you sure you want to discard your unsaved changes?")}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 px-5 pb-5">
              <button type="button" onClick={() => setConfirmReset(false)} className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                {tx("होइन", "No")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEv(JSON.parse(baseline) as EvalState);
                  setConfirmReset(false);
                  toast.info(tx("परिवर्तनहरू रद्द गरिए।", "Unsaved changes discarded."));
                }}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {tx("हो, रद्द गर्नुहोस्", "Yes, Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Official Print Signatures (uses exact ReportSignatures prop) */}
      <div className="hidden print:block pt-8">
        <ReportSignatures
          signatures={[
            { role: tx("शिक्षकको दस्तखत", "Teacher Signature"), name: selectedTeacherName },
            { role: tx("विभागीय प्रमुख", "Head of Department"), name: "" },
            { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
          ]}
        />
      </div>
    </div>
  );
}
