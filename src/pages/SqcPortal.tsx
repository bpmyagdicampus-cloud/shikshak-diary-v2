import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ClipboardCheck, AlertCircle, BarChart3, Settings2, FileSpreadsheet, Plus, Users, BookMarked, CheckCircle2, XCircle, Clock, User } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { todayIso } from "../lib/calendarDays";
import { logAudit } from "../lib/audit";
import { computeAutoRemark, formatDuration, formatTimeRange12h, isClassHeldStatus, minutesDiff } from "../lib/sqcHelpers";
import { displayDate } from "../lib/dates";
import BsDateInput from "../components/common/BsDateInput";
import { deleteRecordById, toggleRecordActive } from "../lib/recordCrud";
import RecordActionsBar from "../components/common/RecordActionsBar";
import SqcPeriodTimesSetup from "../components/sqc/SqcPeriodTimesSetup";
import SqcReportsView from "../components/sqc/SqcReportsView";
import SqcSummaryView from "../components/sqc/SqcSummaryView";
import SqcTodayChecklist from "../components/sqc/SqcTodayChecklist";
import {
  useSqc,
  type SqcIssueCategory,
  type SqcIssuePriority,
  type SqcIssueStatus,
  type TeacherStatus,
} from "../hooks/useSqc";

type Tab = "new" | "reports" | "summary" | "setup";

export default function SqcPortal() {
  const { tx } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const sqc = useSqc();

  const canManage = can.campusAdmin || can.deptHead || can.superAdmin;
  const canLogClass = can.student || can.campusAdmin || can.deptHead || can.superAdmin;

  const [tab, setTab] = useState<Tab>(canLogClass ? "new" : "reports");
  const [newMode, setNewMode] = useState<"log" | "issue">("log");
  const [busy, setBusy] = useState(false);

  // Daily log form state
  const [selectedOpt, setSelectedOpt] = useState("");
  const [logDate, setLogDate] = useState(todayIso());
  const [periodNo, setPeriodNo] = useState(1);
  const [teacherStatus, setTeacherStatus] = useState<TeacherStatus>("taught");
  const [scheduledStart, setScheduledStart] = useState("06:30");
  const [scheduledEnd, setScheduledEnd] = useState("07:20");
  const [timeSourceNote, setTimeSourceNote] = useState("");
  const [actualArrival, setActualArrival] = useState("");
  const [actualDeparture, setActualDeparture] = useState("");
  const [notHeldReason, setNotHeldReason] = useState("Teacher Absent");
  const [notHeldNote, setNotHeldNote] = useState("");
  const [swappedNote, setSwappedNote] = useState("");
  const [presentStudents, setPresentStudents] = useState("");
  const [totalStudents, setTotalStudents] = useState("");
  const [topicCovered, setTopicCovered] = useState("");
  const [creativeActivities, setCreativeActivities] = useState("");
  const [qualityRating, setQualityRating] = useState(4);
  const [remarks, setRemarks] = useState("");

  // Issue form state
  const [issueOpt, setIssueOpt] = useState("");
  const [category, setCategory] = useState<SqcIssueCategory>("teaching");
  const [priority, setPriority] = useState<SqcIssuePriority>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requestedSolution, setRequestedSolution] = useState("");

  const optMap = useMemo(() => {
    const m = new Map<string, typeof sqc.options[number]>();
    sqc.options.forEach((o) => m.set(`${o.classSubjectId}|${o.sectionId}`, o));
    return m;
  }, [sqc.options]);

  // Auto-fill scheduled start/end from sqc_period_times whenever Class or Period changes
  useEffect(() => {
    const opt = selectedOpt ? optMap.get(selectedOpt) : undefined;
    const found = sqc.getPeriodTime(opt?.classId ?? null, periodNo);
    if (found) {
      setScheduledStart(found.startTime);
      setScheduledEnd(found.endTime);
      setTimeSourceNote(
        found.source === "program"
          ? tx("कार्यक्रम अनुसारको समय स्वतः भरियो", "Program-specific time auto-filled")
          : found.source === "routine"
          ? tx("दैनिक कक्षा तालिका (रूटिन) बाट समय स्वतः भरियो", "Auto-filled from Daily Class Routine")
          : tx("सबैका लागि डिफल्ट समय स्वतः भरियो", "Default schedule auto-filled"),
      );
    } else {
      setTimeSourceNote("");
    }
  }, [selectedOpt, periodNo, sqc.periodTimes, optMap, sqc.getPeriodTime, tx]);

  const classLabel = (csId: string | null, secId: string | null) =>
    csId && secId ? optMap.get(`${csId}|${secId}`)?.label ?? "—" : "—";

  const issueStatusText = (s: SqcIssueStatus) =>
    ({
      open: tx("खुला", "Open"),
      in_review: tx("समीक्षामा", "In review"),
      resolved: tx("समाधान भयो", "Resolved"),
      rejected: tx("अस्वीकृत", "Rejected"),
    })[s];

  const kpis = useMemo(() => {
    const total = sqc.logs.length;
    const taught = sqc.logs.filter((l) => isClassHeldStatus(l.teacherStatus)).length;
    const notTaught = sqc.logs.filter((l) => l.teacherStatus === "not_taught").length;
    const lateCount = sqc.logs.filter((l) => {
      const d = minutesDiff(l.scheduledStart, l.actualArrival);
      return d !== null && d > 2;
    }).length;
    const rated = sqc.logs.filter((l) => l.qualityRating !== null);
    const avgRating = rated.length
      ? (rated.reduce((sum, l) => sum + (l.qualityRating ?? 0), 0) / rated.length).toFixed(1)
      : "—";
    const openIssues = sqc.issues.filter((i) => i.status === "open" || i.status === "in_review").length;
    return {
      total,
      taughtPct: total ? `${Math.round((taught / total) * 100)}%` : "—",
      notTaught,
      lateCount,
      avgRating,
      openIssues,
    };
  }, [sqc.logs, sqc.issues]);

  const submitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const [csId, secId] = selectedOpt.split("|");
    if (!csId || !secId) {
      toast.error(tx("कक्षा-विषय छनोट गर्नुहोस्।", "Select a class-subject."));
      return;
    }
    setBusy(true);
    const held = teacherStatus === "taught" || teacherStatus === "substitute";
    const composedRemarks = held
      ? [swappedNote.trim() ? `[Swapped: ${swappedNote.trim()}]` : "", remarks.trim()].filter(Boolean).join(" ")
      : [`[Reason: ${notHeldReason}]`, notHeldNote.trim(), remarks.trim()].filter(Boolean).join(" ");
    const err = await sqc.addLog({
      classSubjectId: csId,
      sectionId: secId,
      logDate,
      periodNo,
      teacherStatus: held ? "taught" : "not_taught",
      scheduledStart,
      scheduledEnd,
      actualArrival: held ? actualArrival : "",
      actualDeparture: held ? actualDeparture : "",
      presentStudents: held && presentStudents ? Number(presentStudents) : null,
      totalStudents: held && totalStudents ? Number(totalStudents) : null,
      topicCovered: held ? topicCovered : "",
      creativeActivities: held ? creativeActivities : "",
      qualityRating: held ? qualityRating : null,
      remarks: composedRemarks,
    });
    setBusy(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("SQC रेकर्ड सुरक्षित भयो।", "SQC log saved."));
    void logAudit({
      action: "create",
      entityType: "sqc_log",
      summary: `SQC log ${logDate} P${periodNo} (${teacherStatus})`,
    });
    setActualArrival("");
    setActualDeparture("");
    setTopicCovered("");
    setCreativeActivities("");
    setRemarks("");
    setNotHeldNote("");
    setSwappedNote("");
    setPresentStudents("");
    setTotalStudents("");
  };

  const submitIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      toast.error(tx("कम्तीमा ३ अक्षरको शीर्षक लेख्नुहोस्।", "Title must be at least 3 characters."));
      return;
    }
    const [csId, secId] = issueOpt ? issueOpt.split("|") : ["", ""];
    setBusy(true);
    const err = await sqc.addIssue({
      classSubjectId: csId || "",
      sectionId: secId || "",
      category,
      priority,
      title,
      description,
      requestedSolution,
    });
    setBusy(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("समस्या / समाधान अनुरोध पेश भयो।", "Issue / request submitted."));
    void logAudit({
      action: "create",
      entityType: "sqc_issue",
      summary: `SQC issue: ${title.trim().slice(0, 80)}`,
    });
    setTitle("");
    setDescription("");
    setRequestedSolution("");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{tx("विद्यार्थी गुणस्तर नियन्त्रण (SQC)", "Student Quality Control (SQC)")}</h1>
          <p className="helper mt-1">
            {tx("कक्षा अनुगमन, पिरियड समय सेटअप, विस्तृत प्रतिवेदन, सारांश विश्लेषण र समस्या समाधान व्यवस्थापन।", "Class monitoring, period time setup, detailed reports, summary analytics, and issue tracking.")}
          </p>
        </div>
        {canManage && (
          <Link to="/department/sqc-comparison" className="btn-ghost text-xs">
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            {tx("SQC बनाम शिक्षक डायरी तुलना", "Compare SQC vs Teacher Diary")}
          </Link>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("कुल अभिलेख", "Total logs")}</div>
          <div className="mt-1 text-2xl font-semibold">{kpis.total}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("पढाइ दर", "Taught rate")}</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700">{kpis.taughtPct}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("नपढाइएको", "Not taught")}</div>
          <div className="mt-1 text-2xl font-semibold text-rose-700">{kpis.notTaught}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("ढिलो आगमन", "Late arrivals")}</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700">{kpis.lateCount}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("औसत मूल्याङ्कन", "Avg. rating")}</div>
          <div className="mt-1 text-2xl font-semibold">{`${kpis.avgRating} / 5`}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("खुला समस्या", "Open issues")}</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700">{kpis.openIssues}</div>
        </div>
      </div>

      {/* 4 Main Tabs — मोबाइल र डेस्कटप दुवैमा चिटिक्क एकै लाइनमा */}
      <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-2 no-scrollbar dark:border-slate-700 print:hidden">
        <button
          type="button"
          onClick={() => setTab("new")}
          className={`${tab === "new" ? "btn" : "btn-ghost"} min-h-[34px] h-8 shrink-0 whitespace-nowrap px-2.5 text-[11.5px] sm:h-9 sm:px-3.5 sm:text-xs`}
        >
          <ClipboardCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {tx("नयाँ", "New")}
        </button>
        <button
          type="button"
          onClick={() => setTab("reports")}
          className={`${tab === "reports" ? "btn" : "btn-ghost"} min-h-[34px] h-8 shrink-0 whitespace-nowrap px-2.5 text-[11.5px] sm:h-9 sm:px-3.5 sm:text-xs`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {tx("रिपोर्ट", "Reports")}
        </button>
        <button
          type="button"
          onClick={() => setTab("summary")}
          className={`${tab === "summary" ? "btn" : "btn-ghost"} min-h-[34px] h-8 shrink-0 whitespace-nowrap px-2.5 text-[11.5px] sm:h-9 sm:px-3.5 sm:text-xs`}
        >
          <BarChart3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {tx("सारांश", "Summary")}
        </button>
        {canManage && (
          <button
            type="button"
            onClick={() => setTab("setup")}
            className={`${tab === "setup" ? "btn" : "btn-ghost"} min-h-[34px] h-8 shrink-0 whitespace-nowrap px-2.5 text-[11.5px] sm:h-9 sm:px-3.5 sm:text-xs`}
          >
            <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {tx("सेटअप", "Setup")}
          </button>
        )}
      </div>

      {sqc.error && <div className="card text-sm text-red-700">{sqc.error}</div>}

      {/* TAB 1: NEW RECORD (CLASS LOG OR ISSUE) */}
      {tab === "new" && (
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setNewMode("log")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${newMode === "log" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /> {tx("कक्षा अनुगमन रेकर्ड", "Class monitoring log")}
            </button>
            <button
              type="button"
              onClick={() => setNewMode("issue")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${newMode === "issue" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
            >
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> {tx("समस्या / अनुरोध पेश", "Submit issue / request")}
            </button>
          </div>

          {newMode === "log" && canLogClass && (
            <div className="space-y-4">
              <SqcTodayChecklist
                routineCards={sqc.routineCards}
                options={sqc.options}
                logs={sqc.logs}
                onSaveLog={sqc.addLog}
              />
            
            <form onSubmit={submitLog} className="card space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{tx("नयाँ कक्षा अनुगमन अभिलेख", "New class monitoring log")}</h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 num dark:bg-indigo-950 dark:text-indigo-300">
                  {displayDate(logDate, "bs")}
                </span>
              </div>

              {/* 1. Date (BS) + 2. Subject (auto-shows Teacher) + 3. Period (auto-shows Assigned time) */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("विषय र कक्षा छान्नुहोस् *", "Subject & Class *")}</label>
                  <select className="field mt-1" required value={selectedOpt} onChange={(e) => setSelectedOpt(e.target.value)}>
                    <option value="">{tx("कक्षा र विषय छनोट गर्नुहोस्…", "Select class & subject…")}</option>
                    {sqc.options.map((o) => (
                      <option key={`${o.classSubjectId}|${o.sectionId}`} value={`${o.classSubjectId}|${o.sectionId}`}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  {selectedOpt && optMap.get(selectedOpt) && (
                    <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      {tx("शिक्षक:", "Teacher:")} {optMap.get(selectedOpt)?.teacherName || tx("नतोकिएको", "Not assigned")}
                    </div>
                  )}
                </div>

                <div>
                  <BsDateInput
                    label={tx("मिति (BS) *", "Date (BS) *")}
                    value={logDate}
                    onChange={(v) => { if (v) setLogDate(v); }}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("पिरियड *", "Period *")}</label>
                    {(scheduledStart || scheduledEnd) && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 num dark:text-indigo-300">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatTimeRange12h(scheduledStart, scheduledEnd)}
                      </span>
                    )}
                  </div>
                  <select className="field mt-1" value={periodNo} onChange={(e) => setPeriodNo(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>{tx(`Period ${n}`, `Period ${n}`)}</option>
                    ))}
                  </select>
                  {timeSourceNote && (
                    <p className="mt-1 text-[10px] text-slate-500">{timeSourceNote}</p>
                  )}
                </div>
              </div>

              {/* 4. Class Held / Not Held Toggle */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-600 dark:text-slate-300">{tx("कक्षा स्थिति", "Class Status")}</span>
                <div className="grid grid-cols-2 gap-2 sm:max-w-sm">
                  <button
                    type="button"
                    onClick={() => setTeacherStatus("taught")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      teacherStatus === "taught" || teacherStatus === "substitute"
                        ? "border-emerald-600 bg-emerald-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {tx("पढाइ भयो (Held)", "Class Held")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeacherStatus("not_taught")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      teacherStatus !== "taught" && teacherStatus !== "substitute"
                        ? "border-rose-600 bg-rose-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    {tx("पढाइ भएन (Not Held)", "Not Held")}
                  </button>
                </div>
              </div>

              {/* NOT HELD: Only Reason + Short Note (No Arrival/Departure/Topic!) */}
              {teacherStatus !== "taught" && teacherStatus !== "substitute" ? (
                <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
                  <div>
                    <label className="text-xs font-semibold text-rose-800 dark:text-rose-200">{tx("पढाइ नहुनुको कारण *", "Reason for Not Held *")}</label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {["Teacher Absent", "Students Absent", "Program", "Other"].map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setNotHeldReason(r)}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            notHeldReason === r
                              ? "bg-rose-600 text-white"
                              : "border border-rose-200 bg-white text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    className="field bg-white dark:bg-slate-900"
                    placeholder={tx("छोटो कारण वा थप विवरण लेख्नुहोस्…", "Short reason or note…")}
                    value={notHeldNote}
                    onChange={(e) => setNotHeldNote(e.target.value)}
                  />
                </div>
              ) : (
                /* CLASS HELD: Actual Times (blank by default), live preview, Swapped note, Topic, Activities, Remarks */
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/30 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/10">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("शिक्षक आएको समय", "Actual arrival")}</label>
                      <input className="field mt-1 bg-white dark:bg-slate-900" type="time" value={actualArrival} onChange={(e) => setActualArrival(e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("शिक्षक गएको समय", "Actual departure")}</label>
                      <input className="field mt-1 bg-white dark:bg-slate-900" type="time" value={actualDeparture} onChange={(e) => setActualDeparture(e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("उपस्थित विद्यार्थी", "Present students")}</label>
                      <input className="field mt-1 bg-white dark:bg-slate-900" type="number" min={0} placeholder="e.g. 28" value={presentStudents} onChange={(e) => setPresentStudents(e.target.value)} />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("कुल विद्यार्थी", "Total students")}</label>
                      <input className="field mt-1 bg-white dark:bg-slate-900" type="number" min={0} placeholder="e.g. 35" value={totalStudents} onChange={(e) => setTotalStudents(e.target.value)} />
                    </div>
                  </div>

                  {(actualArrival || actualDeparture) && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {tx("समय गणना:", "Time check:")}
                      </span>
                      {computeAutoRemark(scheduledStart, scheduledEnd, actualArrival || null, actualDeparture || null, tx).map((n) => (
                        <span key={n} className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">{n}</span>
                      ))}
                      {actualArrival && actualDeparture && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 num dark:bg-emerald-950/70 dark:text-emerald-300">
                          {tx("कक्षा अवधि:", "In class:")} {formatDuration(minutesDiff(actualArrival, actualDeparture))}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="grid gap-3 sm:grid-cols-2">
                    <input className="field bg-white dark:bg-slate-900" placeholder={tx("पढाइएको विषयवस्तु / पाठ (Topic covered)", "Topic covered")} value={topicCovered} onChange={(e) => setTopicCovered(e.target.value)} />
                    <input className="field bg-white dark:bg-slate-900" placeholder={tx("कक्षाका गतिविधिहरू (Activities)", "Creative / class activities")} value={creativeActivities} onChange={(e) => setCreativeActivities(e.target.value)} />
                    <input className="field bg-white dark:bg-slate-900" placeholder={tx("अन्य टिप्पणी / कैफियत (Remarks)", "Remarks (optional)")} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                    <input className="field bg-white dark:bg-slate-900" placeholder={tx("पिरियड साटिएको नोट (ऐच्छिक: जस्तै P3 → P1)", "Swapped period note (optional, e.g. P3 → P1)")} value={swappedNote} onChange={(e) => setSwappedNote(e.target.value)} />
                  </div>

                  <div className="sm:w-44">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("गुणस्तर मूल्याङ्कन", "Quality rating")}</label>
                    <select className="field mt-1 bg-white dark:bg-slate-900" value={qualityRating} onChange={(e) => setQualityRating(Number(e.target.value))}>
                      {[5, 4, 3, 2, 1].map((n) => (
                        <option key={n} value={n}>{`${n} / 5`}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <button type="submit" disabled={busy} className="btn w-full justify-center sm:w-auto">
                <Plus className="h-4 w-4" aria-hidden="true" /> {tx("अभिलेख सुरक्षित गर्नुहोस्", "Save SQC log")}
              </button>
            </form>
            </div>
          )}

          {newMode === "issue" && (
            <div className="space-y-4">
              <form onSubmit={submitIssue} className="card space-y-4">
                <h2 className="text-base font-semibold">{tx("शिक्षण-सिकाइ समस्या / समाधान अनुरोध", "Submit teaching-learning issue / request")}</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <select className="field" value={issueOpt} onChange={(e) => setIssueOpt(e.target.value)}>
                    <option value="">{tx("सम्बन्धित कक्षा (वैकल्पिक)", "Related class (optional)")}</option>
                    {sqc.options.map((o) => (
                      <option key={`${o.classSubjectId}|${o.sectionId}`} value={`${o.classSubjectId}|${o.sectionId}`}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <select className="field" value={category} onChange={(e) => setCategory(e.target.value as SqcIssueCategory)}>
                    <option value="teaching">{tx("शिक्षण विधि", "Teaching method")}</option>
                    <option value="punctuality">{tx("समयपालना", "Punctuality")}</option>
                    <option value="syllabus">{tx("पाठ्यक्रम", "Syllabus")}</option>
                    <option value="resources">{tx("शैक्षिक सामग्री", "Resources")}</option>
                    <option value="environment">{tx("कक्षा वातावरण", "Environment")}</option>
                    <option value="other">{tx("अन्य", "Other")}</option>
                  </select>
                  <select className="field" value={priority} onChange={(e) => setPriority(e.target.value as SqcIssuePriority)}>
                    <option value="low">{tx("सामान्य", "Low")}</option>
                    <option value="medium">{tx("मध्यम", "Medium")}</option>
                    <option value="high">{tx("अति आवश्यक", "High")}</option>
                  </select>
                  <input className="field sm:col-span-2 lg:col-span-3" required placeholder={tx("समस्याको शीर्षक", "Issue title")} value={title} onChange={(e) => setTitle(e.target.value)} />
                  <textarea className="field sm:col-span-2 lg:col-span-3 min-h-20" placeholder={tx("विस्तृत विवरण", "Detailed description")} value={description} onChange={(e) => setDescription(e.target.value)} />
                  <textarea className="field sm:col-span-2 lg:col-span-3 min-h-20" placeholder={tx("अपेक्षित समाधान / अनुरोध", "Requested solution")} value={requestedSolution} onChange={(e) => setRequestedSolution(e.target.value)} />
                </div>
                <button type="submit" disabled={busy} className="btn">
                  <Plus className="h-4 w-4" aria-hidden="true" /> {tx("अनुरोध पेश गर्नुहोस्", "Submit request")}
                </button>
              </form>

              <div className="space-y-3">
                {sqc.issues.map((item) => (
                  <div key={item.id} className={`card space-y-2 ${!item.isActive ? "opacity-60" : ""}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold">{item.title}</div>
                      <div className="flex items-center gap-2">
                        <span className="badge badge-neutral">{item.category}</span>
                        <span className={`badge ${item.status === "resolved" ? "badge-success" : item.status === "open" ? "badge-warning" : "badge-neutral"}`}>
                          {issueStatusText(item.status)}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">{classLabel(item.classSubjectId, item.sectionId)}</p>
                    {item.description && <p className="text-sm">{item.description}</p>}
                    {item.requestedSolution && (
                      <p className="text-sm text-slate-700 dark:text-slate-300">
                        <strong>{tx("अपेक्षित समाधान:", "Requested solution:")}</strong> {item.requestedSolution}
                      </p>
                    )}
                    {item.resolutionNote && (
                      <p className="text-sm text-emerald-700 dark:text-emerald-400">
                        <strong>{tx("निर्णय / समाधान:", "Resolution:")}</strong> {item.resolutionNote}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <div className="flex flex-wrap gap-2">
                        {canManage && item.status !== "resolved" && (
                          <>
                            <button
                              type="button"
                              className="btn-ghost text-xs"
                              onClick={async () => {
                                const err = await sqc.updateIssueStatus(item.id, "in_review", item.resolutionNote);
                                if (err) toast.error(err);
                                else toast.success(tx("समीक्षामा राखियो", "Marked in review"));
                              }}
                            >
                              {tx("समीक्षामा राख्नुहोस्", "Mark in review")}
                            </button>
                            <button
                              type="button"
                              className="btn text-xs"
                              onClick={async () => {
                                const note = window.prompt(tx("समाधानको टिप्पणी लेख्नुहोस्:", "Enter resolution note:"), item.resolutionNote);
                                if (note === null) return;
                                const err = await sqc.updateIssueStatus(item.id, "resolved", note);
                                if (err) toast.error(err);
                                else toast.success(tx("समाधान भयो", "Resolved"));
                              }}
                            >
                              {tx("समाधान चिन्ह लगाउनुहोस्", "Mark resolved")}
                            </button>
                          </>
                        )}
                      </div>
                      <RecordActionsBar
                        compact
                        onToggleActive={
                          canManage
                            ? async () => {
                                const err = await toggleRecordActive("sqc_issues", item.id, !item.isActive);
                                if (err) toast.error(err);
                                else { toast.success(!item.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void sqc.reload(); }
                              }
                            : undefined
                        }
                        isActive={item.isActive}
                        onDelete={
                          canManage
                            ? async () => {
                                if (!window.confirm(tx("यो समस्या अभिलेख मेटाउने?", "Delete this issue?"))) return;
                                const err = await deleteRecordById("sqc_issues", item.id);
                                if (err) toast.error(err);
                                else { toast.success(tx("मेटियो", "Deleted")); void sqc.reload(); }
                              }
                            : undefined
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REPORTS */}
      {tab === "reports" && (
        <SqcReportsView
          logs={sqc.logs}
          options={sqc.options}
          campusName={campusName}
          datePref={datePref}
          canManage={canManage}
          onReload={sqc.reload}
          onRespond={sqc.respondToLog}
        />
      )}

      {/* TAB 3: SUMMARY */}
      {tab === "summary" && <SqcSummaryView logs={sqc.logs} options={sqc.options} />}

      {/* TAB 4: SETUP */}
      {tab === "setup" && canManage && (
        <div className="space-y-5">
          <SqcPeriodTimesSetup
            classes={sqc.classes}
            periodTimes={sqc.periodTimes}
            tableReady={sqc.periodTableReady}
            onSave={sqc.savePeriodTime}
            onClear={sqc.clearPeriodTime}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Link to="/classes" className="card flex items-center gap-3 transition-colors hover:border-indigo-400">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                <BookMarked className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-semibold">{tx("कक्षा र सेक्सन व्यवस्थापन", "Classes & sections")}</div>
                <div className="text-xs text-slate-500">{tx("SQC मा देखिने कक्षा र सेक्सनहरू व्यवस्थापन गर्नुहोस्।", "Manage classes and sections used in SQC.")}</div>
              </div>
            </Link>
            <Link to="/students" className="card flex items-center gap-3 transition-colors hover:border-indigo-400">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-sm font-semibold">{tx("विद्यार्थी र SQC प्रतिनिधि", "Students & SQC representatives")}</div>
                <div className="text-xs text-slate-500">{tx("विद्यार्थी खाता, लगइन र SQC प्रतिनिधि तोक्नुहोस्।", "Manage student logins and SQC representative roles.")}</div>
              </div>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
