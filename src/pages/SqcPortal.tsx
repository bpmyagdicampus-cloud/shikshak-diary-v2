import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ClipboardCheck, AlertCircle, BarChart3, Download, FileSpreadsheet, Printer, Plus } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { downloadCsv, downloadExcel, printOrPdf, type ExportTable } from "../lib/exporters";
import { logAudit } from "../lib/audit";
import { deleteRecordById, toggleRecordActive } from "../lib/recordCrud";
import RecordActionsBar from "../components/common/RecordActionsBar";
import RecordDetailModal from "../components/common/RecordDetailModal";
import {
  useSqc,
  type SqcIssueCategory,
  type SqcIssuePriority,
  type SqcIssueRow,
  type SqcIssueStatus,
  type SqcLogRow,
  type TeacherStatus,
} from "../hooks/useSqc";

type Tab = "logs" | "issues" | "summary";

function isLate(scheduled: string | null, actual: string | null): boolean {
  if (!scheduled || !actual) return false;
  return actual > scheduled;
}

export default function SqcPortal() {
  const { tx } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const sqc = useSqc();

  const canManageIssues = can.campusAdmin || can.deptHead || can.superAdmin;
  const canLogClass = can.student || can.campusAdmin || can.superAdmin;

  const [tab, setTab] = useState<Tab>("logs");
  const [busy, setBusy] = useState(false);
  const [viewingLog, setViewingLog] = useState<SqcLogRow | null>(null);
  const [viewingIssue, setViewingIssue] = useState<SqcIssueRow | null>(null);

  // Daily log form state
  const [selectedOpt, setSelectedOpt] = useState("");
  const [logDate, setLogDate] = useState(todayIso());
  const [periodNo, setPeriodNo] = useState(1);
  const [teacherStatus, setTeacherStatus] = useState<TeacherStatus>("taught");
  const [scheduledStart, setScheduledStart] = useState("06:30");
  const [actualArrival, setActualArrival] = useState("06:30");
  const [actualDeparture, setActualDeparture] = useState("07:20");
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
    const m = new Map<string, string>();
    sqc.options.forEach((o) => m.set(`${o.classSubjectId}|${o.sectionId}`, o.label));
    return m;
  }, [sqc.options]);

  const classLabel = (csId: string | null, secId: string | null) =>
    csId && secId ? optMap.get(`${csId}|${secId}`) ?? "—" : "—";

  const statusText = (s: TeacherStatus) =>
    ({
      taught: tx("पढाइ भयो", "Taught"),
      not_taught: tx("पढाइ भएन", "Not taught"),
      substitute: tx("वैकल्पिक शिक्षक", "Substitute"),
      holiday: tx("बिदा", "Holiday"),
      cancelled: tx("रद्द", "Cancelled"),
    })[s];

  const issueStatusText = (s: SqcIssueStatus) =>
    ({
      open: tx("खुला", "Open"),
      in_review: tx("समीक्षामा", "In review"),
      resolved: tx("समाधान भयो", "Resolved"),
      rejected: tx("अस्वीकृत", "Rejected"),
    })[s];

  const kpis = useMemo(() => {
    const total = sqc.logs.length;
    const taught = sqc.logs.filter((l) => l.teacherStatus === "taught" || l.teacherStatus === "substitute").length;
    const notTaught = sqc.logs.filter((l) => l.teacherStatus === "not_taught").length;
    const lateCount = sqc.logs.filter((l) => isLate(l.scheduledStart, l.actualArrival)).length;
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
    const err = await sqc.addLog({
      classSubjectId: csId,
      sectionId: secId,
      logDate,
      periodNo,
      teacherStatus,
      scheduledStart,
      actualArrival,
      actualDeparture,
      topicCovered,
      creativeActivities,
      qualityRating,
      remarks,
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
    setTopicCovered("");
    setCreativeActivities("");
    setRemarks("");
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

  const exportTable = (): ExportTable => ({
    title: tx("विद्यार्थी गुणस्तर नियन्त्रण (SQC) समरी प्रतिवेदन", "Student Quality Control (SQC) Summary Report"),
    campus: campusName,
    meta: [
      [tx("कुल अभिलेख", "Total logs"), String(kpis.total)],
      [tx("पढाइ प्रतिशत", "Taught %"), kpis.taughtPct],
      [tx("नपढाइएको कक्षा", "Not taught"), String(kpis.notTaught)],
      [tx("ढिलो आगमन", "Late arrivals"), String(kpis.lateCount)],
      [tx("औसत गुणस्तर मूल्याङ्कन", "Avg. quality rating"), kpis.avgRating],
      [tx("खुला समस्या", "Open issues"), String(kpis.openIssues)],
    ],
    headers: [
      tx("मिति", "Date"),
      tx("कक्षा-विषय", "Class / Subject"),
      tx("घण्टी", "Period"),
      tx("स्थिति", "Status"),
      tx("आगमन", "Arrival"),
      tx("प्रस्थान", "Departure"),
      tx("विषयवस्तु", "Topic"),
      tx("रचनात्मक गतिविधि", "Creative activities"),
      tx("रेटिङ", "Rating"),
    ],
    rows: sqc.logs.map((l) => [
      displayDate(l.logDate, datePref),
      classLabel(l.classSubjectId, l.sectionId),
      l.periodNo,
      statusText(l.teacherStatus),
      l.actualArrival ?? "—",
      l.actualDeparture ?? "—",
      l.topicCovered,
      l.creativeActivities,
      l.qualityRating ?? "—",
    ]),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{tx("विद्यार्थी गुणस्तर नियन्त्रण (SQC)", "Student Quality Control (SQC)")}</h1>
          <p className="helper mt-1">
            {tx("कक्षा सञ्चालन, शिक्षकको आगमन/प्रस्थान समय, सिकाइ समस्या, समाधान अनुरोध र रचनात्मक गतिविधि अभिलेख।", "Track class delivery, teacher arrival/departure time, learning issues, solution requests, and creative activities.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" disabled={!sqc.logs.length} onClick={() => downloadCsv(exportTable(), "sqc-report")}>
            <Download className="h-4 w-4" aria-hidden="true" /> CSV
          </button>
          <button type="button" className="btn-ghost" disabled={!sqc.logs.length} onClick={() => downloadExcel(exportTable(), "sqc-report")}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Excel
          </button>
          <button type="button" className="btn-ghost" disabled={!sqc.logs.length} onClick={() => printOrPdf(exportTable())}>
            <Printer className="h-4 w-4" aria-hidden="true" /> {tx("छाप्नुहोस्", "Print")}
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <div className="card p-4">
          <div className="text-xs text-slate-500">{tx("कुल अभिलेख", "Total logs")}</div>
          <div className="mt-1 text-2xl font-semibold">{kpis.total}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">{tx("पढाइ दर", "Taught rate")}</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700">{kpis.taughtPct}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">{tx("नपढाइएको", "Not taught")}</div>
          <div className="mt-1 text-2xl font-semibold text-rose-700">{kpis.notTaught}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">{tx("ढिलो आगमन", "Late arrivals")}</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700">{kpis.lateCount}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">{tx("औसत मूल्याङ्कन", "Avg. rating")}</div>
          <div className="mt-1 text-2xl font-semibold">{kpis.avgRating} / 5</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">{tx("खुला समस्या", "Open issues")}</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700">{kpis.openIssues}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
        <button type="button" onClick={() => setTab("logs")} className={tab === "logs" ? "btn-primary" : "btn-ghost"}>
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" /> {tx("दैनिक अनुगमन", "Daily logs")}
        </button>
        <button type="button" onClick={() => setTab("issues")} className={tab === "issues" ? "btn-primary" : "btn-ghost"}>
          <AlertCircle className="h-4 w-4" aria-hidden="true" /> {tx("समस्या र समाधान", "Issues & requests")}
        </button>
        <button type="button" onClick={() => setTab("summary")} className={tab === "summary" ? "btn-primary" : "btn-ghost"}>
          <BarChart3 className="h-4 w-4" aria-hidden="true" /> {tx("समरी प्रतिवेदन", "Summary report")}
        </button>
      </div>

      {sqc.error && <div className="card text-sm text-red-700">{sqc.error}</div>}

      {/* TAB 1: DAILY CLASS LOGS */}
      {tab === "logs" && (
        <div className="space-y-6">
          {canLogClass && (
            <form onSubmit={submitLog} className="card space-y-4">
              <h2 className="text-base font-semibold">{tx("नयाँ कक्षा अनुगमन अभिलेख", "New class monitoring log")}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select className="field sm:col-span-2" required value={selectedOpt} onChange={(e) => setSelectedOpt(e.target.value)}>
                  <option value="">{tx("कक्षा र विषय छनोट गर्नुहोस्…", "Select class & subject…")}</option>
                  {sqc.options.map((o) => (
                    <option key={`${o.classSubjectId}|${o.sectionId}`} value={`${o.classSubjectId}|${o.sectionId}`}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input className="field" type="date" required value={logDate} onChange={(e) => setLogDate(e.target.value)} />
                <input className="field" type="number" min={1} max={12} required value={periodNo} onChange={(e) => setPeriodNo(Number(e.target.value))} placeholder={tx("घण्टी नं", "Period no.")} />
                <select className="field" value={teacherStatus} onChange={(e) => setTeacherStatus(e.target.value as TeacherStatus)}>
                  <option value="taught">{tx("पढाइ भयो", "Taught")}</option>
                  <option value="not_taught">{tx("पढाइ भएन", "Not taught")}</option>
                  <option value="substitute">{tx("वैकल्पिक शिक्षक", "Substitute")}</option>
                  <option value="holiday">{tx("बिदा", "Holiday")}</option>
                  <option value="cancelled">{tx("रद्द", "Cancelled")}</option>
                </select>
                <input className="field" type="time" value={scheduledStart} onChange={(e) => setScheduledStart(e.target.value)} title={tx("तोकिएको सुरु समय", "Scheduled start")} />
                <input className="field" type="time" value={actualArrival} onChange={(e) => setActualArrival(e.target.value)} title={tx("आगमन समय", "Actual arrival")} />
                <input className="field" type="time" value={actualDeparture} onChange={(e) => setActualDeparture(e.target.value)} title={tx("प्रस्थान समय", "Actual departure")} />
                <input className="field sm:col-span-2" placeholder={tx("पढाइएको विषयवस्तु / एकाइ", "Topic covered")} value={topicCovered} onChange={(e) => setTopicCovered(e.target.value)} />
                <input className="field sm:col-span-2" placeholder={tx("रचनात्मक गतिविधिहरू", "Creative activities")} value={creativeActivities} onChange={(e) => setCreativeActivities(e.target.value)} />
                <select className="field" value={qualityRating} onChange={(e) => setQualityRating(Number(e.target.value))}>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n} / 5</option>
                  ))}
                </select>
                <input className="field sm:col-span-2 lg:col-span-3" placeholder={tx("अन्य टिप्पणी (वैकल्पिक)", "Remarks (optional)")} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              </div>
              <button type="submit" disabled={busy} className="btn-primary">
                <Plus className="h-4 w-4" aria-hidden="true" /> {tx("अभिलेख सुरक्षित गर्नुहोस्", "Save SQC log")}
              </button>
            </form>
          )}

          <div className="card overflow-x-auto">
            {sqc.loading ? (
              <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>
            ) : !sqc.logs.length ? (
              <p className="text-sm text-slate-500">{tx("अहिलेसम्म कुनै SQC अभिलेख छैन।", "No SQC logs recorded yet.")}</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
                    <th className="py-2 pr-3">{tx("मिति", "Date")}</th>
                    <th className="py-2 pr-3">{tx("कक्षा-विषय", "Class / Subject")}</th>
                    <th className="py-2 pr-3">{tx("घण्टी", "P")}</th>
                    <th className="py-2 pr-3">{tx("स्थिति", "Status")}</th>
                    <th className="py-2 pr-3">{tx("समय", "Time")}</th>
                    <th className="py-2 pr-3">{tx("विषयवस्तु", "Topic")}</th>
                    <th className="py-2 pr-3">{tx("रेटिङ", "Rating")}</th>
                    <th className="py-2 pr-3">{tx("कार्य", "Action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sqc.logs.map((l) => (
                    <tr key={l.id} className={`border-b border-slate-100 dark:border-slate-800 ${!l.isActive ? "opacity-60" : ""}`}>
                      <td className="py-2 pr-3 whitespace-nowrap">{displayDate(l.logDate, datePref)}</td>
                      <td className="py-2 pr-3">{classLabel(l.classSubjectId, l.sectionId)}</td>
                      <td className="py-2 pr-3">{l.periodNo}</td>
                      <td className="py-2 pr-3">
                        <span className={`badge ${l.teacherStatus === "taught" ? "badge-success" : l.teacherStatus === "not_taught" ? "badge-danger" : "badge-warning"}`}>
                          {statusText(l.teacherStatus)}
                        </span>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap text-xs">
                        {l.actualArrival ?? "—"} – {l.actualDeparture ?? "—"}
                        {isLate(l.scheduledStart, l.actualArrival) && (
                          <span className="ml-1 text-amber-700">({tx("ढिलो", "late")})</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">{l.topicCovered || "—"}</td>
                      <td className="py-2 pr-3">{l.qualityRating ? `${l.qualityRating}/5` : "—"}</td>
                      <td className="py-2 pr-3">
                        <RecordActionsBar
                          compact
                          onView={() => setViewingLog(l)}
                          onToggleActive={canManageIssues ? async () => {
                            const err = await toggleRecordActive("sqc_logs", l.id, !l.isActive);
                            if (err) toast.error(err);
                            else { toast.success(!l.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void sqc.reload(); }
                          } : undefined}
                          isActive={l.isActive}
                          onDelete={canManageIssues ? async () => {
                            if (!window.confirm(tx("यो SQC अभिलेख मेटाउने?", "Delete this SQC log?"))) return;
                            const err = await deleteRecordById("sqc_logs", l.id);
                            if (err) toast.error(err);
                            else { toast.success(tx("मेटियो", "Deleted")); void sqc.reload(); }
                          } : undefined}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ISSUES & SOLUTION REQUESTS */}
      {tab === "issues" && (
        <div className="space-y-6">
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
            <button type="submit" disabled={busy} className="btn-primary">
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
                {canManageIssues && item.status !== "resolved" && (
                  <div className="flex flex-wrap gap-2 pt-2">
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
                      className="btn-primary text-xs"
                      onClick={async () => {
                        const note = window.prompt(tx("समाधानको टिप्पणी लेख्नुहोस्:", "Enter resolution note:"), item.resolutionNote);
                        if (note === null) return;
                        const err = await sqc.updateIssueStatus(item.id, "resolved", note);
                        if (err) toast.error(err);
                        else {
                          toast.success(tx("समाधान भयो", "Resolved"));
                          void logAudit({
                            action: "resolve",
                            entityType: "sqc_issue",
                            entityId: item.id,
                            summary: `Resolved SQC issue: ${item.title.slice(0, 80)}`,
                          });
                        }
                      }}
                    >
                      {tx("समाधान चिन्ह लगाउनुहोस्", "Mark resolved")}
                    </button>
                  </div>
                )}
                  </div>
                  <RecordActionsBar
                    compact
                    onView={() => setViewingIssue(item)}
                    onToggleActive={canManageIssues ? async () => {
                      const err = await toggleRecordActive("sqc_issues", item.id, !item.isActive);
                      if (err) toast.error(err);
                      else { toast.success(!item.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void sqc.reload(); }
                    } : undefined}
                    isActive={item.isActive}
                    onDelete={canManageIssues ? async () => {
                      if (!window.confirm(tx("यो समस्या अभिलेख मेटाउने?", "Delete this issue?"))) return;
                      const err = await deleteRecordById("sqc_issues", item.id);
                      if (err) toast.error(err);
                      else { toast.success(tx("मेटियो", "Deleted")); void sqc.reload(); }
                    } : undefined}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {viewingLog && (
        <RecordDetailModal
          title={classLabel(viewingLog.classSubjectId, viewingLog.sectionId)}
          subtitle={`${displayDate(viewingLog.logDate, datePref)} · P${viewingLog.periodNo}`}
          isActive={viewingLog.isActive}
          fields={[
            { label: tx("मिति", "Date"), value: displayDate(viewingLog.logDate, datePref) },
            { label: tx("पिरियड", "Period"), value: viewingLog.periodNo },
            { label: tx("अवस्था", "Status"), value: statusText(viewingLog.teacherStatus) },
            { label: tx("तोकिएको समय", "Scheduled"), value: viewingLog.scheduledStart },
            { label: tx("आगमन / प्रस्थान", "Arrival / Departure"), value: `${viewingLog.actualArrival ?? "—"} – ${viewingLog.actualDeparture ?? "—"}` },
            { label: tx("पढाइएको विषयवस्तु", "Topic covered"), value: viewingLog.topicCovered },
            { label: tx("रचनात्मक गतिविधि", "Creative activities"), value: viewingLog.creativeActivities },
            { label: tx("मूल्याङ्कन", "Rating"), value: viewingLog.qualityRating ? `${viewingLog.qualityRating}/5` : "—" },
            { label: tx("कैफियत", "Remarks"), value: viewingLog.remarks },
          ]}
          onClose={() => setViewingLog(null)}
        />
      )}

      {viewingIssue && (
        <RecordDetailModal
          title={viewingIssue.title}
          subtitle={classLabel(viewingIssue.classSubjectId, viewingIssue.sectionId)}
          isActive={viewingIssue.isActive}
          fields={[
            { label: tx("श्रेणी", "Category"), value: viewingIssue.category },
            { label: tx("प्राथमिकता", "Priority"), value: viewingIssue.priority },
            { label: tx("अवस्था", "Status"), value: issueStatusText(viewingIssue.status) },
            { label: tx("विवरण", "Description"), value: viewingIssue.description },
            { label: tx("अपेक्षित समाधान", "Requested solution"), value: viewingIssue.requestedSolution },
            { label: tx("निर्णय / समाधान", "Resolution"), value: viewingIssue.resolutionNote },
          ]}
          onClose={() => setViewingIssue(null)}
        />
      )}

      {/* TAB 3: SUMMARY REPORT */}
      {tab === "summary" && (
        <div className="card space-y-3">
          <h2 className="text-base font-semibold">{tx("SQC सारांश", "SQC summary")}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {tx("माथिका CSV, Excel वा छाप्नुहोस् बटनबाट पूर्ण SQC प्रतिवेदन डाउनलोड वा प्रिन्ट गर्न सकिन्छ।", "Use the CSV, Excel, or Print buttons above to download or print the complete SQC report.")}
          </p>
        </div>
      )}
    </div>
  );
}
