import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  BookOpen,
  FileCheck2,
  Activity,
  Printer,
  FileSpreadsheet,
  RefreshCw,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { downloadExcel, printOrPdf, type ExportTable } from "../lib/exporters";
import PlanStatusBadge from "../components/plans/PlanStatusBadge";
import type { PlanStatus } from "../hooks/usePlanning";

type SubTab = "diary" | "plans" | "activities";

interface TeacherOpt {
  id: string;
  name: string;
}

interface DiaryRow {
  id: string;
  entry_date: string;
  teacher_user_id: string;
  class_subject_id: string;
  topic_taught: string;
  lh: number;
  students_present: number | null;
  students_total: number | null;
}

interface PlanReportRow {
  id: string;
  kind: "unit" | "lesson" | "blended";
  title: string;
  classSubjectId: string;
  teacherId: string | null;
  dateLabel: string;
  lh: number;
  status: PlanStatus;
}

interface ActivityReportRow {
  id: string;
  source: "activity" | "leave" | "peer";
  date: string;
  teacherId: string;
  title: string;
  detail: string;
  statusOrQty: string;
}

export default function TeacherReports() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const myUserId = useAuthStore((s) => s.session?.user.id ?? null);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const isAdminOrHod = can.campusAdmin || can.deptHead || can.superAdmin;

  const [subTab, setSubTab] = useState<SubTab>("plans");
  const [teacherId, setTeacherId] = useState<string>(isAdminOrHod ? "" : (myUserId ?? ""));
  const [planStatusFilter, setPlanStatusFilter] = useState<"approved" | "submitted" | "all">("approved");
  const [loading, setLoading] = useState(false);

  const [campusName, setCampusName] = useState("");
  const [teachers, setTeachers] = useState<TeacherOpt[]>([]);
  const [csMap, setCsMap] = useState<Map<string, { label: string; teacherId: string | null }>>(new Map());
  const [diaries, setDiaries] = useState<DiaryRow[]>([]);
  const [plans, setPlans] = useState<PlanReportRow[]>([]);
  const [activities, setActivities] = useState<ActivityReportRow[]>([]);

  useEffect(() => {
    if (!isAdminOrHod && myUserId) setTeacherId(myUserId);
  }, [isAdminOrHod, myUserId]);

  const loadAll = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const [orgRes, memRes, csRes] = await Promise.all([
        supabase.from("organizations").select("name,name_en").eq("id", orgId).maybeSingle(),
        supabase
          .from("memberships")
          .select("user_id")
          .eq("org_id", orgId)
          .in("role", ["teacher", "department_head", "campus_admin"])
          .eq("is_active", true),
        supabase.from("class_subjects").select("id,class_id,subject_id,teacher_user_id").eq("org_id", orgId).is("archived_at", null),
      ]);

      const orgData = orgRes.data as { name: string; name_en: string | null } | null;
      if (orgData) setCampusName(pick(orgData.name, orgData.name_en));

      const memIds = [...new Set(asRows<{ user_id: string }>(memRes.data).map((m) => m.user_id))];
      const csRows = asRows<{ id: string; class_id: string; subject_id: string; teacher_user_id: string | null }>(csRes.data);
      const classIds = [...new Set(csRows.map((c) => c.class_id))];
      const subjIds = [...new Set(csRows.map((c) => c.subject_id))];

      const [profRes, clsRes, subRes] = await Promise.all([
        memIds.length ? supabase.from("profiles").select("id,full_name,email").in("id", memIds) : Promise.resolve({ data: [] }),
        classIds.length ? supabase.from("classes").select("id,name,name_en").in("id", classIds) : Promise.resolve({ data: [] }),
        subjIds.length ? supabase.from("subjects").select("id,name,name_en").in("id", subjIds) : Promise.resolve({ data: [] }),
      ]);

      const tOpts: TeacherOpt[] = asRows<{ id: string; full_name: string | null; email: string | null }>(profRes.data)
        .map((p) => ({ id: p.id, name: p.full_name || p.email || "—" }))
        .sort((a, b) => a.name.localeCompare(b.name));
      setTeachers(tOpts);

      const cMap = new Map(asRows<{ id: string; name: string; name_en: string | null }>(clsRes.data).map((c) => [c.id, pick(c.name, c.name_en)]));
      const sMap = new Map(asRows<{ id: string; name: string; name_en: string | null }>(subRes.data).map((s) => [s.id, pick(s.name, s.name_en)]));
      const nextCsMap = new Map<string, { label: string; teacherId: string | null }>();
      csRows.forEach((r) => {
        nextCsMap.set(r.id, {
          label: `${cMap.get(r.class_id) ?? "—"} · ${sMap.get(r.subject_id) ?? "—"}`,
          teacherId: r.teacher_user_id,
        });
      });
      setCsMap(nextCsMap);

      const csIds = csRows.map((r) => r.id);

      // Load Diary, Plans (Units + Lessons + Blended), and Activities (teaching_activities + leaves + peer)
      const [dRes, uRes, lRes, bRes, actRes, leaveRes, peerRes] = await Promise.all([
        supabase
          .from("diary_entries")
          .select("id,entry_date,teacher_user_id,class_subject_id,topic_taught,lh,students_present,students_total")
          .eq("org_id", orgId)
          .order("entry_date", { ascending: false })
          .limit(300),
        csIds.length
          ? supabase
              .from("course_units")
              .select("id,class_subject_id,unit_no,title,planned_lh,start_date,end_date,status")
              .in("class_subject_id", csIds)
              .is("archived_at", null)
              .order("unit_no")
          : Promise.resolve({ data: [] }),
        csIds.length
          ? supabase
              .from("lesson_plans")
              .select("id,class_subject_id,teacher_user_id,title,plan_date,lh,status")
              .in("class_subject_id", csIds)
              .order("plan_date", { ascending: false })
          : Promise.resolve({ data: [] }),
        csIds.length
          ? supabase
              .from("blended_plans")
              .select("id,class_subject_id,title,plan_date,status")
              .in("class_subject_id", csIds)
              .order("plan_date", { ascending: false })
          : Promise.resolve({ data: [] }),
        memIds.length
          ? supabase
              .from("teaching_activities")
              .select("id,teacher_user_id,activity_date,title,details,quantity")
              .in("teacher_user_id", memIds)
              .order("activity_date", { ascending: false })
              .limit(200)
          : Promise.resolve({ data: [] }),
        supabase
          .from("leave_requests")
          .select("id,user_id,start_date,end_date,reason,status")
          .eq("org_id", orgId)
          .order("start_date", { ascending: false })
          .limit(150),
        supabase
          .from("peer_observations")
          .select("id,observer_user_id,observed_user_id,observation_date,topic,strengths")
          .eq("org_id", orgId)
          .order("observation_date", { ascending: false })
          .limit(150),
      ]);

      setDiaries(asRows<DiaryRow>(dRes.data));

      const planList: PlanReportRow[] = [];
      asRows<{ id: string; class_subject_id: string; unit_no: number; title: string; planned_lh: number; start_date: string | null; end_date: string | null; status: PlanStatus }>(uRes.data).forEach((u) => {
        const info = nextCsMap.get(u.class_subject_id);
        planList.push({
          id: u.id,
          kind: "unit",
          title: `${tx("एकाइ", "Unit")} ${u.unit_no}: ${u.title}`,
          classSubjectId: u.class_subject_id,
          teacherId: info?.teacherId ?? null,
          dateLabel: u.start_date ? `${displayDate(u.start_date, datePref)}${u.end_date ? ` – ${displayDate(u.end_date, datePref)}` : ""}` : "—",
          lh: Number(u.planned_lh) || 0,
          status: u.status,
        });
      });
      asRows<{ id: string; class_subject_id: string; teacher_user_id: string; title: string; plan_date: string; lh: number; status: PlanStatus }>(lRes.data).forEach((l) => {
        planList.push({
          id: l.id,
          kind: "lesson",
          title: l.title,
          classSubjectId: l.class_subject_id,
          teacherId: l.teacher_user_id || nextCsMap.get(l.class_subject_id)?.teacherId || null,
          dateLabel: displayDate(l.plan_date, datePref),
          lh: Number(l.lh) || 0,
          status: l.status,
        });
      });
      asRows<{ id: string; class_subject_id: string; title: string; plan_date: string; status: PlanStatus }>(bRes.data).forEach((b) => {
        const info = nextCsMap.get(b.class_subject_id);
        planList.push({
          id: b.id,
          kind: "blended",
          title: b.title,
          classSubjectId: b.class_subject_id,
          teacherId: info?.teacherId ?? null,
          dateLabel: displayDate(b.plan_date, datePref),
          lh: 0,
          status: b.status,
        });
      });
      setPlans(planList);

      const actList: ActivityReportRow[] = [];
      asRows<{ id: string; teacher_user_id: string; activity_date: string; title: string; details: string; quantity: number }>(actRes.data).forEach((a) => {
        actList.push({
          id: `act-${a.id}`,
          source: "activity",
          date: a.activity_date,
          teacherId: a.teacher_user_id,
          title: a.title,
          detail: a.details || "—",
          statusOrQty: `${a.quantity ?? 1}`,
        });
      });
      asRows<{ id: string; user_id: string; start_date: string; end_date: string; reason: string; status: string }>(leaveRes.data).forEach((lv) => {
        actList.push({
          id: `lv-${lv.id}`,
          source: "leave",
          date: lv.start_date,
          teacherId: lv.user_id,
          title: tx("बिदा अनुरोध", "Leave Request"),
          detail: `${lv.reason || "—"} (${displayDate(lv.start_date, datePref)} – ${displayDate(lv.end_date, datePref)})`,
          statusOrQty: lv.status,
        });
      });
      asRows<{ id: string; observer_user_id: string; observed_user_id: string; observation_date: string; topic: string; strengths: string }>(peerRes.data).forEach((po) => {
        actList.push({
          id: `po-${po.id}`,
          source: "peer",
          date: po.observation_date,
          teacherId: po.observed_user_id || po.observer_user_id,
          title: `${tx("सहकर्मी अवलोकन", "Peer Observation")}: ${po.topic || "—"}`,
          detail: po.strengths || "—",
          statusOrQty: tx("सम्पन्न", "Done"),
        });
      });
      actList.sort((a, b) => b.date.localeCompare(a.date));
      setActivities(actList);
    } finally {
      setLoading(false);
    }
  }, [orgId, datePref, pick, tx]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const teacherName = (id: string | null) => teachers.find((t) => t.id === id)?.name ?? "—";
  const effectiveTeacher = isAdminOrHod ? teacherId : (myUserId ?? "");

  const filteredDiaries = useMemo(
    () => diaries.filter((d) => !effectiveTeacher || d.teacher_user_id === effectiveTeacher),
    [diaries, effectiveTeacher]
  );

  const filteredPlans = useMemo(
    () =>
      plans.filter(
        (p) =>
          (!effectiveTeacher || p.teacherId === effectiveTeacher) &&
          (planStatusFilter === "all" || p.status === planStatusFilter)
      ),
    [plans, effectiveTeacher, planStatusFilter]
  );

  const filteredActivities = useMemo(
    () => activities.filter((a) => !effectiveTeacher || a.teacherId === effectiveTeacher),
    [activities, effectiveTeacher]
  );

  const kindLabel = (k: PlanReportRow["kind"]) =>
    k === "unit" ? tx("वार्षिक/एकाइ", "Annual/Unit") : k === "lesson" ? tx("दैनिक पाठ", "Daily Lesson") : tx("ब्लेन्डेड", "Blended");

  const sourceLabel = (s: ActivityReportRow["source"]) =>
    s === "activity" ? tx("अनुसन्धान/गतिविधि", "Research/Activity") : s === "leave" ? tx("बिदा", "Leave") : tx("सहकर्मी अवलोकन", "Peer Observation");

  const buildExport = (): ExportTable => {
    const tLabel = effectiveTeacher ? teacherName(effectiveTeacher) : tx("सबै शिक्षक", "All Teachers");
    if (subTab === "diary") {
      return {
        title: tx("शिक्षक डायरी प्रतिवेदन", "Teacher Diary Report"),
        campus: campusName,
        meta: [[tx("शिक्षक", "Teacher"), tLabel], [tx("कुल कक्षा", "Total Entries"), String(filteredDiaries.length)]],
        headers: [tx("मिति", "Date"), tx("शिक्षक", "Teacher"), tx("कक्षा-विषय", "Class-Subject"), tx("पढाएको विषयवस्तु", "Topic Taught"), "LH", tx("उपस्थिति", "Attendance")],
        rows: filteredDiaries.map((d) => [
          displayDate(d.entry_date, datePref),
          teacherName(d.teacher_user_id),
          csMap.get(d.class_subject_id)?.label ?? "—",
          d.topic_taught || "—",
          d.lh,
          d.students_present != null ? `${d.students_present}/${d.students_total ?? "?"}` : "—",
        ]),
      };
    }
    if (subTab === "plans") {
      return {
        title: tx("शिक्षक योजना प्रतिवेदन", "Teacher Plans Report"),
        campus: campusName,
        meta: [[tx("शिक्षक", "Teacher"), tLabel], [tx("स्थिति", "Status"), planStatusFilter.toUpperCase()]],
        headers: [tx("प्रकार", "Type"), tx("शिक्षक", "Teacher"), tx("कक्षा-विषय", "Class-Subject"), tx("शीर्षक", "Title"), tx("अवधि/मिति", "Date"), "LH", tx("स्थिति", "Status")],
        rows: filteredPlans.map((p) => [
          kindLabel(p.kind),
          teacherName(p.teacherId),
          csMap.get(p.classSubjectId)?.label ?? "—",
          p.title,
          p.dateLabel,
          p.lh,
          p.status,
        ]),
      };
    }
    return {
      title: tx("शिक्षक अन्य गतिविधि प्रतिवेदन", "Teacher Other Activities Report"),
      campus: campusName,
      meta: [[tx("शिक्षक", "Teacher"), tLabel]],
      headers: [tx("मिति", "Date"), tx("शिक्षक", "Teacher"), tx("प्रकार", "Category"), tx("शीर्षक", "Title"), tx("विवरण", "Details"), tx("परिमाण/स्थिति", "Qty/Status")],
      rows: filteredActivities.map((a) => [
        displayDate(a.date, datePref),
        teacherName(a.teacherId),
        sourceLabel(a.source),
        a.title,
        a.detail,
        a.statusOrQty,
      ]),
    };
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("शिक्षक प्रतिवेदन (Teacher's Reports)", "Teacher's Reports")}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {tx("शिक्षकको डायरी, स्वीकृत शिक्षण योजना र अन्य गतिविधिहरूको एकीकृत प्रतिवेदन।", "Consolidated reports of teacher diaries, approved teaching plans, and other activities.")}
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button type="button" onClick={() => void loadAll()} className="btn-ghost min-h-[34px] h-8 shrink-0 whitespace-nowrap px-2.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("ताजा पार्नुहोस्", "Refresh")}
          </button>
          <button type="button" onClick={() => downloadExcel(buildExport(), `teacher-${subTab}-report`)} className="btn-ghost min-h-[34px] h-8 shrink-0 whitespace-nowrap px-2.5 text-xs">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Excel
          </button>
          <button type="button" onClick={() => printOrPdf(buildExport())} className="btn min-h-[34px] h-8 shrink-0 whitespace-nowrap px-3 text-xs">
            <Printer className="h-4 w-4" aria-hidden="true" />
            {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      {/* Filters & Sub-tabs */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab("plans")}
            className={subTab === "plans" ? "btn h-9 inline-flex items-center gap-1.5 px-3 text-xs" : "btn-ghost h-9 inline-flex items-center gap-1.5 px-3 text-xs"}
          >
            <FileCheck2 className="h-4 w-4" aria-hidden="true" />
            {tx("स्वीकृत योजना", "Approved Plans")} ({filteredPlans.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("diary")}
            className={subTab === "diary" ? "btn h-9 inline-flex items-center gap-1.5 px-3 text-xs" : "btn-ghost h-9 inline-flex items-center gap-1.5 px-3 text-xs"}
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            {tx("डायरी प्रतिवेदन", "Diary Report")} ({filteredDiaries.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("activities")}
            className={subTab === "activities" ? "btn h-9 inline-flex items-center gap-1.5 px-3 text-xs" : "btn-ghost h-9 inline-flex items-center gap-1.5 px-3 text-xs"}
          >
            <Activity className="h-4 w-4" aria-hidden="true" />
            {tx("अन्य गतिविधि", "Other Activities")} ({filteredActivities.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrHod && (
            <select className="field h-9 w-52 text-xs" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">{tx("सबै शिक्षक", "All Teachers")}</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          )}
          {subTab === "plans" && (
            <select
              className="field h-9 w-40 text-xs"
              value={planStatusFilter}
              onChange={(e) => setPlanStatusFilter(e.target.value as "approved" | "submitted" | "all")}
            >
              <option value="approved">{tx("स्वीकृत मात्र", "Approved only")}</option>
              <option value="submitted">{tx("पेश गरिएका", "Submitted")}</option>
              <option value="all">{tx("सबै स्थिति", "All statuses")}</option>
            </select>
          )}
        </div>
      </div>

      {loading && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("प्रतिवेदन लोड हुँदैछ…", "Loading report…")}</p>}

      {/* Tab 1: Approved Plans Report */}
      {subTab === "plans" && !loading && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          {filteredPlans.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {tx("यो फिल्टरमा कुनै योजना भेटिएन।", "No plans found for this filter.")}
            </p>
          ) : (
            <table className="tbl text-sm">
              <thead>
                <tr>
                  <th>{tx("प्रकार", "Type")}</th>
                  <th>{tx("शिक्षक", "Teacher")}</th>
                  <th>{tx("कक्षा-विषय", "Class-Subject")}</th>
                  <th>{tx("शीर्षक", "Title")}</th>
                  <th>{tx("अवधि / मिति", "Duration / Date")}</th>
                  <th className="text-right">LH</th>
                  <th>{tx("स्थिति", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlans.map((p) => (
                  <tr key={`${p.kind}-${p.id}`}>
                    <td>
                      <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {kindLabel(p.kind)}
                      </span>
                    </td>
                    <td className="font-medium">{teacherName(p.teacherId)}</td>
                    <td className="text-xs text-slate-600 dark:text-slate-300">{csMap.get(p.classSubjectId)?.label ?? "—"}</td>
                    <td className="font-semibold text-slate-900 dark:text-slate-100">{p.title}</td>
                    <td className="num whitespace-nowrap text-xs">{p.dateLabel}</td>
                    <td className="num text-right font-semibold">{p.lh || "—"}</td>
                    <td><PlanStatusBadge status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Tab 2: Diary Report */}
      {subTab === "diary" && !loading && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tx("कुल डायरी प्रविष्टि", "Total Diary Entries")}</p>
              <p className="mt-1 text-xl font-bold text-indigo-700 num dark:text-indigo-300">{filteredDiaries.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">{tx("कुल पढाएको LH", "Total Taught LH")}</p>
              <p className="mt-1 text-xl font-bold text-emerald-700 num dark:text-emerald-300">
                {filteredDiaries.reduce((s, d) => s + (Number(d.lh) || 0), 0)}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
            {filteredDiaries.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {tx("कुनै डायरी प्रविष्टि भेटिएन।", "No diary entries found.")}
              </p>
            ) : (
              <table className="tbl text-sm">
                <thead>
                  <tr>
                    <th>{tx("मिति", "Date")}</th>
                    <th>{tx("शिक्षक", "Teacher")}</th>
                    <th>{tx("कक्षा-विषय", "Class-Subject")}</th>
                    <th>{tx("पढाएको विषयवस्तु", "Topic Taught")}</th>
                    <th className="text-right">LH</th>
                    <th className="text-right">{tx("उपस्थिति", "Attendance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDiaries.map((d) => (
                    <tr key={d.id}>
                      <td className="num whitespace-nowrap text-xs">{displayDate(d.entry_date, datePref)}</td>
                      <td className="font-medium">{teacherName(d.teacher_user_id)}</td>
                      <td className="text-xs text-slate-600 dark:text-slate-300">{csMap.get(d.class_subject_id)?.label ?? "—"}</td>
                      <td className="max-w-sm whitespace-pre-wrap text-xs">{d.topic_taught || "—"}</td>
                      <td className="num text-right font-semibold">{d.lh}</td>
                      <td className="num text-right text-xs">
                        {d.students_present != null ? `${d.students_present}/${d.students_total ?? "?"}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Other Activities Report */}
      {subTab === "activities" && !loading && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          {filteredActivities.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {tx("कुनै अन्य गतिविधि भेटिएन।", "No other activities found.")}
            </p>
          ) : (
            <table className="tbl text-sm">
              <thead>
                <tr>
                  <th>{tx("मिति", "Date")}</th>
                  <th>{tx("शिक्षक", "Teacher")}</th>
                  <th>{tx("प्रकार", "Category")}</th>
                  <th>{tx("शीर्षक", "Title")}</th>
                  <th>{tx("विवरण", "Details")}</th>
                  <th>{tx("परिमाण / स्थिति", "Qty / Status")}</th>
                </tr>
              </thead>
              <tbody>
                {filteredActivities.map((a) => (
                  <tr key={a.id}>
                    <td className="num whitespace-nowrap text-xs">{displayDate(a.date, datePref)}</td>
                    <td className="font-medium">{teacherName(a.teacherId)}</td>
                    <td>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {sourceLabel(a.source)}
                      </span>
                    </td>
                    <td className="font-semibold text-slate-900 dark:text-slate-100">{a.title}</td>
                    <td className="max-w-sm text-xs text-slate-600 dark:text-slate-300">{a.detail}</td>
                    <td className="text-xs font-semibold">{a.statusOrQty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
