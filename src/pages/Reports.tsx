import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, Printer, AlertTriangle, RefreshCw, FileText } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { displayDate } from "../lib/dates";
import { downloadExcel, downloadWord, type ExportTable } from "../lib/exporters";
import { fmtPct } from "../lib/reportMath";
import { todayIso } from "../lib/calendarDays";
import { useReports, listBsMonths } from "../hooks/useReports";
import ReportFilters from "../components/reports/ReportFilters";
import ReportKpis from "../components/reports/ReportKpis";
import ReportTableDesktop from "../components/reports/ReportTableDesktop";
import ReportCardMobile from "../components/reports/ReportCardMobile";
import ReportPrintSheet, { type PrintMeta } from "../components/reports/ReportPrintSheet";
import SubmissionsInbox from "../components/reports/SubmissionsInbox";
import TeacherMonthlySheet from "../components/reports/TeacherMonthlySheet";
import AnnualPlanProgressSheet from "../components/reports/AnnualPlanProgressSheet";

/** प्रतिवेदन पृष्ठ (container). डाटा → useReports; प्रस्तुति → components/reports. */

interface OrgInfo { name: string; name_en: string | null; address: string | null; address_en: string | null; phone: string | null; email: string | null; website: string | null; logo_url: string | null; head_name: string | null }

export default function Reports() {
  const { tx, pick } = useT();
  const { profile } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const r = useReports();
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [deptHeadName, setDeptHeadName] = useState("");
  const [reportTab, setReportTab] = useState<"monthly" | "annual" | "overview">("monthly");

  // क्याम्पसको आधिकारिक विवरण (print header र चीफ हस्ताक्षर)
  useEffect(() => {
    if (!orgId) return;
    supabase.from("organizations").select("name,name_en,address,address_en,phone,email,website,logo_url,head_name").eq("id", orgId).maybeSingle().then(({ data }) => setOrg((data as OrgInfo | null) ?? null));
  }, [orgId]);

  // चयनित विभागको प्रमुखको नाम (हस्ताक्षरका लागि)
  useEffect(() => {
    setDeptHeadName("");
    if (!orgId || !r.filters.deptId) return;
    (async () => {
      const m = await supabase.from("memberships").select("user_id").eq("org_id", orgId).eq("department_id", r.filters.deptId).eq("role", "department_head").eq("is_active", true).limit(1).maybeSingle();
      const uid = (m.data as { user_id: string } | null)?.user_id;
      if (!uid) return;
      const p = await supabase.from("profiles").select("full_name,email").eq("id", uid).maybeSingle();
      const pr = p.data as { full_name: string; email: string } | null;
      setDeptHeadName(pr ? pr.full_name || pr.email : "");
    })();
  }, [orgId, r.filters.deptId]);

  const yearName = r.years.find((y) => y.id === (r.filters.yearId || r.years.find((x) => x.active)?.id))?.name ?? "";
  const yearRange = r.years.find((y) => y.name === yearName);
  const months = useMemo(() => (yearRange ? listBsMonths(yearRange.start, yearRange.end) : []), [yearRange]);
  const monthLabel = r.filters.period === "year" ? tx("पूरा शैक्षिक वर्ष", "Full academic year") : r.filters.bsYm;
  const deptLabel = r.opts.depts.find((d) => d.id === r.filters.deptId)?.label ?? tx("सबै विभाग", "All departments");
  const campusName = org ? pick(org.name, org.name_en) : "";

  const campusAddress = org ? pick(org.address ?? "", org.address_en) : "";
  const printMeta: PrintMeta = {
    campusName,
    campusAddress,
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    yearName,
    periodLabel: monthLabel,
    deptLabel,
    generatedOn: displayDate(todayIso(), "bs"),
    signatures: {
      prepared: profile?.full_name || profile?.email || "",
      deptHead: deptHeadName,
      chief: org?.head_name ?? "",
    },
  };

  const exportTable = (): ExportTable => ({
    title: tx("शैक्षिक कार्यसम्पादन प्रतिवेदन", "Academic performance report"),
    campus: campusName,
    campusAddress,
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    signatures: [
      { role: tx("तयार पार्ने", "Prepared by"), name: profile?.full_name || profile?.email || "" },
      { role: tx("विभागीय प्रमुख", "Department head"), name: deptHeadName },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
    meta: [
      [tx("शैक्षिक वर्ष", "Academic year"), yearName],
      [tx("अवधि", "Period"), monthLabel],
      [tx("विभाग", "Department"), deptLabel],
      [tx("सञ्चालित कक्षा", "Classes conducted"), String(r.kpis.totalClasses)],
      [tx("औसत उपस्थिति", "Avg. attendance"), fmtPct(r.kpis.avgAttendance)],
      [tx("योजना स्वीकृत", "Plans approved"), fmtPct(r.kpis.approvedPct)],
      [tx("सक्रिय शिक्षक", "Active teachers"), String(r.kpis.activeTeachers)],
    ],
    headers: [tx("शिक्षक", "Teacher"), tx("विभाग", "Department"), tx("कक्षा", "Class"), tx("विषय", "Subject"), tx("योजना LH", "Planned LH"), tx("सञ्चालित LH", "Done LH"), tx("उपस्थिति %", "Attendance %"), tx("स्वीकृत %", "Approved %"), tx("प्रगति %", "Progress %")],
    rows: r.rows.map((x) => [x.teacherName, x.deptName, x.className, x.subjectName, x.lhPlanned, x.lhDone, fmtPct(x.attendancePct), fmtPct(x.approvedPct), Math.round(x.progress)]),
    footer: tx("हस्ताक्षर: तयार पार्ने ____________   विभागीय प्रमुख ____________   क्याम्पस प्रमुख ____________", "Signature: Prepared by ____________   Department head ____________   Campus Chief ____________"),
  });

  const fileBase = `report-${r.filters.period === "year" ? yearName : r.filters.bsYm}`;
  const canExport = r.rows.length > 0;

  return (
    <div className="space-y-6">
      <div className="tab-bar border-b border-slate-200 pb-2 print:hidden dark:border-slate-700">
        <button type="button" className={reportTab === "monthly" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"} onClick={() => setReportTab("monthly")}>{tx("शिक्षक मासिक प्रतिवेदन", "Teacher monthly report")}</button>
        <button type="button" className={reportTab === "annual" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"} onClick={() => setReportTab("annual")}>{tx("वार्षिक योजना बनाम वास्तविक प्रगति", "Annual plan vs actual")}</button>
        <button type="button" className={reportTab === "overview" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"} onClick={() => setReportTab("overview")}>{tx("विभागीय सारांश र Inbox", "Department overview & inbox")}</button>
      </div>
      {reportTab === "monthly" ? <TeacherMonthlySheet /> : reportTab === "annual" ? <AnnualPlanProgressSheet /> : (<>
      <div data-print-hide className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="min-w-0">
          <h1 className="page-title">{tx("प्रतिवेदन", "Reports")}</h1>
          <p className="helper mt-1">{tx("शिक्षक र विभागअनुसार शैक्षिक प्रगति। डिफल्टमा चालु BS महिना।", "Teaching progress by teacher and department. Defaults to the current BS month.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!canExport} onClick={() => downloadWord(exportTable(), fileBase)} className="btn-ghost btn-sm whitespace-nowrap"><FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />MS Word</button>
          <button type="button" disabled={!canExport} onClick={() => downloadExcel(exportTable(), fileBase)} className="btn-ghost btn-sm whitespace-nowrap"><FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />Excel</button>
          <button type="button" disabled={!canExport} onClick={() => window.print()} className="btn btn-sm whitespace-nowrap"><Printer className="h-3.5 w-3.5" aria-hidden="true" />{tx("प्रिन्ट / PDF", "Print / PDF")}</button>
        </div>
      </div>

      <ReportFilters
        filters={r.filters}
        onChange={r.setFilters}
        years={r.years.map((y) => ({ id: y.id, name: y.name }))}
        months={months}
        depts={r.opts.depts}
        subjects={r.opts.subjects}
        teachers={r.opts.teachers}
      />

      {r.error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{tx("प्रतिवेदन लोड गर्न सकिएन।", "Could not load the report.")} <span className="helper text-rose-600">{r.error}</span></p></div>
          <button type="button" onClick={() => void r.reload()} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button>
        </div>
      )}

      <div data-print-hide className="print:hidden"><ReportKpis k={r.kpis} loading={r.loading} /></div>

      {r.loading && r.rows.length === 0 && <div className="card space-y-3 print:hidden">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}

      {!r.loading && !r.error && r.rows.length === 0 && (
        <div className="card py-12 text-center print:hidden"><p className="card-title">{tx("यस दायरामा डाटा छैन", "No data in this range")}</p><p className="helper mt-1">{tx("फिल्टर परिवर्तन गरेर हेर्नुहोस्।", "Try changing the filters.")}</p></div>
      )}

      {r.rows.length > 0 && (
        <div data-print-hide className="print:hidden">
          <ReportTableDesktop rows={r.rows} />
          <ReportCardMobile rows={r.rows} />
        </div>
      )}

      <ReportPrintSheet meta={printMeta} kpis={r.kpis} rows={r.rows} />

      <SubmissionsInbox currentPeriodKey={monthLabel} currentSummary={{ classes: r.kpis.totalClasses, avg_attendance: r.kpis.avgAttendance, approved_pct: r.kpis.approvedPct, active_teachers: r.kpis.activeTeachers }} />
      </>)}
    </div>
  );
}
