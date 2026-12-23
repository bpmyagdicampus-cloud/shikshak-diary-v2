import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, FileSpreadsheet, FileText, Printer, RefreshCw } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { downloadWord, downloadExcel, type ExportTable } from "../../lib/exporters";
import {
  useAnnualPlanProgress,
  type UnitProgressStatus,
} from "../../hooks/useAnnualPlanProgress";

type StatusFilter = "all" | "behind" | "in_progress" | "completed" | "not_started";

export default function AnnualPlanProgressSheet() {
  const { tx, lang } = useT();
  const { can } = useAuth();
  const canPickTeacher = can.superAdmin || can.campusAdmin || can.deptHead;

  const [teacherId, setTeacherId] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const { teachers, data, loading, error, reload } = useAnnualPlanProgress(canPickTeacher ? teacherId : "");

  const visibleSubjects = useMemo(() => {
    if (!data) return [];
    const bySub = subjectFilter === "all" ? data.subjects : data.subjects.filter((s) => s.csId === subjectFilter);
    if (statusFilter === "all") return bySub;
    return bySub
      .map((s) => ({ ...s, rows: s.rows.filter((r) => r.status === statusFilter) }))
      .filter((s) => s.rows.length > 0);
  }, [data, subjectFilter, statusFilter]);

  const statusLabel = (st: UnitProgressStatus): string => {
    if (st === "completed") return tx("सम्पन्न", "Completed");
    if (st === "behind") return tx("तालिकाभन्दा पछाडि", "Behind schedule");
    if (st === "in_progress") return tx("जारी छ", "In progress");
    if (st === "unmapped") return tx("योजनामा नमिलिएको", "Unmapped");
    return tx("सुरु नभएको", "Not started");
  };

  const statusClass = (st: UnitProgressStatus): string => {
    if (st === "completed") return "text-emerald-700 font-medium dark:text-emerald-400";
    if (st === "behind") return "text-rose-700 font-semibold dark:text-rose-400";
    if (st === "in_progress") return "text-blue-700 font-medium dark:text-blue-400";
    if (st === "unmapped") return "text-amber-700 font-medium dark:text-amber-400";
    return "text-slate-600 dark:text-slate-400";
  };

  const buildExport = (): ExportTable => {
    const headers = [
      tx("विषय / कक्षा", "Class / Subject"),
      tx("एकाइ", "Unit"),
      tx("योजना अवधि", "Planned period"),
      tx("वास्तविक मिति", "Actual dates"),
      tx("योजना LH", "Planned LH"),
      tx("पढाएको LH", "LH taught"),
      tx("फरक LH", "Variance LH"),
      tx("अवस्था", "Status"),
    ];
    const rows: (string | number)[][] = [];
    for (const s of visibleSubjects) {
      for (const r of s.rows) {
        rows.push([
          s.heading,
          r.unitLabel,
          r.plannedPeriodLabel,
          r.actualPeriodLabel,
          r.plannedLh,
          r.taughtLh,
          r.varianceLh,
          r.overdueDays > 0 ? `${statusLabel(r.status)} (+${r.overdueDays}d)` : statusLabel(r.status),
        ]);
      }
    }
    return {
      title: tx("वार्षिक योजना बनाम वास्तविक शिक्षण प्रगति", "Annual Plan vs Actual Teaching Progress"),
      campus: data?.campusNameEn || data?.campusName || "",
      meta: [
        [tx("शिक्षक", "Teacher"), data?.teacherName ?? ""],
        [tx("मिति सम्म", "As of"), data?.asOfBsPretty ?? ""],
        [tx("शैक्षिक वर्ष", "Academic year"), data?.yearName ?? ""],
        [tx("कुल योजना LH", "Total planned LH"), String(data?.summary.totalPlannedLh ?? 0)],
        [tx("पढाएको LH", "Total taught LH"), String(data?.summary.totalTaughtLh ?? 0)],
        [tx("प्रगति %", "Progress %"), `${data?.summary.pct ?? 0}%`],
      ],
      headers,
      rows,
      footer: tx("हस्ताक्षर: शिक्षक ____________   विभागीय प्रमुख ____________   क्याम्पस प्रमुख ____________", "Signature: Teacher ____________   Department Head ____________   Campus Chief ____________"),
    };
  };

  const canExport = visibleSubjects.some((s) => s.rows.length > 0);
  const fileBase = `annual-plan-vs-actual-${data?.yearName || "report"}`;

  if (loading && !data) {
    return <div className="card space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-10 w-full" />)}</div>;
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{tx("वार्षिक योजना तुलना लोड गर्न सकिएन।", "Could not load annual plan comparison.")} <span className="helper text-rose-600">{error}</span></p></div>
        <button type="button" onClick={() => void reload()} className="btn-ghost"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button>
      </div>
    );
  }

  if (!data) {
    return <div className="card py-12 text-center"><p className="card-title">{tx("डाटा उपलब्ध छैन", "No data available")}</p></div>;
  }

  return (
    <div className="space-y-5">
      {/* Toolbar (hidden on print) */}
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          {canPickTeacher && teachers.length > 0 && (
            <label className="block">
              <span className="label">{tx("शिक्षक", "Teacher")}</span>
              <select className="input mt-1 min-w-[180px]" value={teacherId} onChange={(e) => { setTeacherId(e.target.value); setSubjectFilter("all"); }}>
                <option value="">{tx("डिफल्ट / मेरो", "Default / Mine")}</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
          )}
          <label className="block">
            <span className="label">{tx("विषय", "Subject")}</span>
            <select className="input mt-1 min-w-[200px]" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
              <option value="all">{tx("सबै विषयहरू", "All subjects")}</option>
              {data.subjects.map((s) => <option key={s.csId} value={s.csId}>{s.heading}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!canExport} onClick={() => downloadWord(buildExport(), fileBase)} className="btn-ghost btn-sm whitespace-nowrap"><FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />MS Word</button>
          <button type="button" disabled={!canExport} onClick={() => downloadExcel(buildExport(), fileBase)} className="btn-ghost btn-sm whitespace-nowrap"><FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />Excel</button>
          <button type="button" disabled={!canExport} onClick={() => window.print()} className="btn btn-sm whitespace-nowrap"><Printer className="h-3.5 w-3.5" aria-hidden="true" />{tx("प्रिन्ट / PDF", "Print / PDF")}</button>
        </div>
      </div>

      {/* KPI Strip (hidden on print) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 print:hidden">
        <div className="card p-3">
          <p className="text-xs text-slate-500">{tx("कुल योजना LH", "Planned LH")}</p>
          <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">{data.summary.totalPlannedLh}</p>
        </div>
        <div className="card p-3">
          <p className="text-xs text-slate-500">{tx("पढाएको LH", "Taught LH")}</p>
          <p className="mt-1 text-xl font-semibold text-blue-700 dark:text-blue-400">{data.summary.totalTaughtLh}</p>
        </div>
        <div className="card p-3">
          <p className="text-xs text-slate-500">{tx("बाँकी LH", "Remaining LH")}</p>
          <p className="mt-1 text-xl font-semibold text-slate-700 dark:text-slate-200">{data.summary.totalRemainingLh}</p>
        </div>
        <div className="card p-3">
          <p className="text-xs text-slate-500">{tx("कुल प्रगति", "Overall Progress")}</p>
          <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-slate-100">{data.summary.pct}%</p>
        </div>
        <div className="card p-3">
          <p className="flex items-center gap-1 text-xs text-rose-600"><Clock className="h-3.5 w-3.5" aria-hidden="true" />{tx("पछाडि परेका", "Behind")}</p>
          <p className="mt-1 text-xl font-semibold text-rose-700 dark:text-rose-400">{data.summary.behindCount}</p>
        </div>
        <div className="card p-3">
          <p className="flex items-center gap-1 text-xs text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />{tx("सम्पन्न एकाइ", "Completed")}</p>
          <p className="mt-1 text-xl font-semibold text-emerald-700 dark:text-emerald-400">{data.summary.completedCount}</p>
        </div>
      </div>

      {/* Status Filter Pills (hidden on print) */}
      <div className="flex flex-wrap gap-1.5 print:hidden">
        {([
          ["all", tx("सबै", "All")],
          ["behind", `${tx("तालिकाभन्दा पछाडि", "Behind schedule")} (${data.summary.behindCount})`],
          ["in_progress", `${tx("जारी छ", "In progress")} (${data.summary.inProgressCount})`],
          ["completed", `${tx("सम्पन्न", "Completed")} (${data.summary.completedCount})`],
          ["not_started", `${tx("सुरु नभएको", "Not started")} (${data.summary.notStartedCount})`],
        ] as [StatusFilter, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              statusFilter === key
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Printable Report Sheet matching reference screenshot */}
      <div className={`print-sheet report-sheet card overflow-hidden border-t-4 border-t-indigo-600 p-5 sm:p-7 print:border-0 print:p-0 print:shadow-none ${lang === "ne" ? "report-ne" : "report-en"}`} data-lang={lang}>
        {/* Official Header */}
        <div className="border-b border-slate-900 pb-4 text-center dark:border-slate-600">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-500">{tx("त्रिभुवन विश्वविद्यालय सम्बन्धन प्राप्त", "TRIBHUVAN UNIVERSITY AFFILIATE")}</p>
          <h2 className="mt-1 text-2xl font-bold uppercase tracking-wide text-slate-900 dark:text-slate-100">{data.campusNameEn || data.campusName}</h2>
          {data.campusAddress && <p className="text-xs text-slate-500">{data.campusAddress}</p>}
          <div className="mt-2.5 inline-block rounded-full border border-slate-200 bg-slate-100 px-4 py-1 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            {tx("वार्षिक योजना बनाम वास्तविक शिक्षण प्रगति", "Annual Plan vs Actual Teaching Progress")}
          </div>
        </div>

        {/* Meta line */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700 dark:text-slate-300">
          <p>
            <span>{tx("शिक्षक:", "Teacher:")} </span>
            <strong className="font-semibold text-slate-900 dark:text-slate-100">{data.teacherName}</strong>
            <span className="mx-1.5 text-slate-400">·</span>
            <span>{tx("मिति सम्म", "as of")} {data.asOfBsPretty}</span>
          </p>
          {data.yearName && <p className="text-xs text-slate-500">{tx("शैक्षिक वर्ष:", "Academic Year:")} {data.yearName}</p>}
        </div>

        {/* Subject Tables */}
        {visibleSubjects.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            {tx("यस फिल्टरमा कुनै एकाइ वा वार्षिक योजना फेला परेन।", "No units or annual plan entries found for this filter.")}
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            {visibleSubjects.map((sub) => (
              <section key={sub.csId} className="space-y-2.5 break-inside-avoid">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
                    {sub.heading} — {sub.taughtTotalLh}/{sub.plannedTotalLh} LH ({sub.pct}%)
                  </h3>
                  {sub.behindCount > 0 && (
                    <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                      {sub.behindCount} {tx("तालिकाभन्दा पछाडि", "behind schedule")}
                    </span>
                  )}
                </div>

                {/* Progress Bar */}
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 print:border print:border-slate-300">
                  <div
                    className={`h-full rounded-full transition-all ${
                      sub.pct >= 90 ? "bg-emerald-500" : sub.behindCount > 0 ? "bg-rose-500" : "bg-blue-600"
                    }`}
                    style={{ width: `${Math.min(100, sub.pct)}%` }}
                  />
                </div>

                {/* Unit Comparison Table */}
                {sub.rows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-700">
                    {tx("यस विषयमा वार्षिक एकाइ योजना (Course Unit) थपिएको छैन।", "No annual course units have been added for this subject yet.")}
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                    <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
                      <thead>
                        <tr className="bg-slate-50 text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                          <th className="border-b border-r border-slate-200 px-3 py-2 font-semibold dark:border-slate-700">{tx("एकाइ", "Unit")}</th>
                          <th className="border-b border-r border-slate-200 px-3 py-2 font-semibold whitespace-nowrap dark:border-slate-700">{tx("योजना अवधि", "Planned period")}</th>
                          <th className="border-b border-r border-slate-200 px-3 py-2 font-semibold whitespace-nowrap dark:border-slate-700">{tx("वास्तविक मिति", "Actual dates")}</th>
                          <th className="border-b border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap dark:border-slate-700">{tx("योजना LH", "Planned LH")}</th>
                          <th className="border-b border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap dark:border-slate-700">{tx("पढाएको LH", "LH taught")}</th>
                          <th className="border-b border-r border-slate-200 px-2.5 py-2 text-right font-semibold whitespace-nowrap dark:border-slate-700">{tx("फरक", "Δ LH")}</th>
                          <th className="border-b border-slate-200 px-3 py-2 font-semibold whitespace-nowrap dark:border-slate-700">{tx("अवस्था", "Status")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sub.rows.map((row) => (
                          <tr
                            key={row.key}
                            className={`border-b border-slate-200 last:border-b-0 dark:border-slate-700 ${
                              row.status === "behind"
                                ? "bg-rose-50/40 dark:bg-rose-950/15"
                                : row.status === "unmapped"
                                  ? "bg-amber-50/40 dark:bg-amber-950/15"
                                  : "hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                            }`}
                          >
                            <td className="border-r border-slate-200 px-3 py-2 text-slate-900 dark:border-slate-700 dark:text-slate-100">
                              <span className="font-medium">{row.unitLabel}</span>
                              {row.diaryCount > 0 && (
                                <span className="ml-1.5 text-[11px] text-slate-400">({row.diaryCount} {tx("डायरी", "entries")})</span>
                              )}
                            </td>
                            <td className="border-r border-slate-200 px-3 py-2 text-slate-700 whitespace-nowrap dark:border-slate-700 dark:text-slate-300">{row.plannedPeriodLabel}</td>
                            <td className="border-r border-slate-200 px-3 py-2 text-slate-600 whitespace-nowrap dark:border-slate-700 dark:text-slate-400">{row.actualPeriodLabel}</td>
                            <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums text-slate-800 dark:border-slate-700 dark:text-slate-200">{row.plannedLh}</td>
                            <td className="border-r border-slate-200 px-2.5 py-2 text-right tabular-nums font-medium text-slate-900 dark:border-slate-700 dark:text-slate-100">{row.taughtLh}</td>
                            <td className={`border-r border-slate-200 px-2.5 py-2 text-right tabular-nums font-medium dark:border-slate-700 ${
                              row.varianceLh > 0 ? "text-emerald-700 dark:text-emerald-400" : row.varianceLh < 0 ? "text-rose-700 dark:text-rose-400" : "text-slate-500"
                            }`}>
                              {row.varianceLh > 0 ? `+${row.varianceLh}` : row.varianceLh}
                            </td>
                            <td className={`px-3 py-2 whitespace-nowrap ${statusClass(row.status)}`}>
                              {statusLabel(row.status)}
                              {row.overdueDays > 0 && (
                                <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-900/60 dark:text-rose-200">
                                  +{row.overdueDays}d
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}

        {/* Print Signature Block */}
        <div className="mt-10 hidden grid-cols-3 gap-6 pt-8 text-center text-xs text-slate-700 print:grid">
          <div>
            <div className="mx-auto mb-1 w-40 border-b border-slate-400" />
            <p className="font-semibold">{tx("शिक्षक", "Teacher")}</p>
            <p className="text-[11px] text-slate-500">{data.teacherName}</p>
          </div>
          <div>
            <div className="mx-auto mb-1 w-40 border-b border-slate-400" />
            <p className="font-semibold">{tx("विभागीय प्रमुख", "Department Head")}</p>
          </div>
          <div>
            <div className="mx-auto mb-1 w-40 border-b border-slate-400" />
            <p className="font-semibold">{tx("क्याम्पस प्रमुख", "Campus Chief")}</p>
            <p className="text-[11px] text-slate-500">{data.campusChief}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
