import { useMemo, useState } from "react";
import { toast } from "sonner";
import { FileText, FileSpreadsheet, Printer, Search, RotateCcw, X, Save } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import { downloadWord, downloadExcel, printOrPdf, type ExportTable } from "../../lib/exporters";
import { computeAutoRemark, formatDuration, isClassHeldStatus, minutesDiff } from "../../lib/sqcHelpers";
import { deleteRecordById, toggleRecordActive } from "../../lib/recordCrud";
import RecordActionsBar from "../common/RecordActionsBar";
import { useReportOrg } from "../reports/ReportLetterhead";
import type {
  SqcAdminStatus,
  SqcClassOption,
  SqcLogRow,
  SqcResponsePayload,
  TeacherStatus,
} from "../../hooks/useSqc";

interface Props {
  logs: SqcLogRow[];
  options: SqcClassOption[];
  campusName: string;
  datePref: "bs" | "ad";
  canManage: boolean;
  onReload: () => Promise<void>;
  onRespond: (id: string, payload: SqcResponsePayload) => Promise<string | null>;
}

export default function SqcReportsView({
  logs,
  options,
  campusName,
  datePref,
  canManage,
  onReload,
  onRespond,
}: Props) {
  const { tx, lang, pick } = useT();
  const org = useReportOrg();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [periodFilter, setPeriodFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [heldFilter, setHeldFilter] = useState<"" | "yes" | "no">("");
  const [search, setSearch] = useState("");
  const [selectedLog, setSelectedLog] = useState<SqcLogRow | null>(null);

  // Admin response form state inside detail modal
  const [respStatus, setRespStatus] = useState<SqcAdminStatus>("pending");
  const [respPerson, setRespPerson] = useState("");
  const [respNote, setRespNote] = useState("");
  const [respAction, setRespAction] = useState("");
  const [savingResp, setSavingResp] = useState(false);

  const optMap = useMemo(() => {
    const m = new Map<string, SqcClassOption>();
    options.forEach((o) => m.set(`${o.classSubjectId}|${o.sectionId}`, o));
    return m;
  }, [options]);

  const classNames = useMemo(() => Array.from(new Set(options.map((o) => o.className))).sort(), [options]);
  const teacherNames = useMemo(
    () => Array.from(new Set(options.map((o) => o.teacherName).filter(Boolean))).sort(),
    [options],
  );

  const statusText = (s: TeacherStatus) =>
    ({
      taught: tx("पढाइ भयो", "Taught"),
      not_taught: tx("पढाइ भएन", "Not taught"),
      substitute: tx("वैकल्पिक शिक्षक", "Substitute"),
      holiday: tx("बिदा", "Holiday"),
      cancelled: tx("रद्द", "Cancelled"),
    })[s];

  const adminStatusText = (s: SqcAdminStatus) =>
    ({
      pending: tx("बाँकी", "Pending"),
      noted: tx("जानकारीमा", "Noted"),
      action_taken: tx("कारबाही भएको", "Action taken"),
      resolved: tx("समाधान भयो", "Resolved"),
    })[s];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (fromDate && l.logDate < fromDate) return false;
      if (toDate && l.logDate > toDate) return false;
      const opt = optMap.get(`${l.classSubjectId}|${l.sectionId}`);
      if (classFilter && opt?.className !== classFilter) return false;
      if (teacherFilter && opt?.teacherName !== teacherFilter) return false;
      if (periodFilter && String(l.periodNo) !== periodFilter) return false;
      if (statusFilter && l.teacherStatus !== statusFilter) return false;
      if (heldFilter === "yes" && !isClassHeldStatus(l.teacherStatus)) return false;
      if (heldFilter === "no" && isClassHeldStatus(l.teacherStatus)) return false;
      if (q) {
        const hay = [
          opt?.label ?? "",
          opt?.teacherName ?? "",
          l.topicCovered,
          l.creativeActivities,
          l.remarks,
          l.adminResponse,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, fromDate, toDate, classFilter, teacherFilter, periodFilter, statusFilter, heldFilter, search, optMap]);

  const resetFilters = () => {
    setFromDate("");
    setToDate("");
    setClassFilter("");
    setTeacherFilter("");
    setPeriodFilter("");
    setStatusFilter("");
    setHeldFilter("");
    setSearch("");
  };

  const openDetail = (l: SqcLogRow) => {
    setSelectedLog(l);
    setRespStatus(l.adminStatus);
    setRespPerson(l.responsiblePerson);
    setRespNote(l.adminResponse);
    setRespAction(l.actionTaken);
  };

  const submitResponse = async () => {
    if (!selectedLog) return;
    setSavingResp(true);
    const err = await onRespond(selectedLog.id, {
      adminStatus: respStatus,
      responsiblePerson: respPerson,
      adminResponse: respNote,
      actionTaken: respAction,
    });
    setSavingResp(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("प्रतिक्रिया सुरक्षित भयो।", "Response saved."));
    setSelectedLog(null);
  };

  const buildExport = (): ExportTable => ({
    title: tx("SQC दैनिक कक्षा अनुगमन प्रतिवेदन", "SQC Daily Class Monitoring Report"),
    campus: org ? pick(org.name, org.name_en) : campusName,
    campusAddress: org ? pick(org.address ?? "", org.address_en) : "",
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    lang,
    meta: [
      [tx("अवधि", "Date range"), `${fromDate || "—"} → ${toDate || "—"}`],
      [tx("कुल अभिलेख", "Total records"), String(filtered.length)],
      [tx("पढाइ भएका", "Classes held"), String(filtered.filter((l) => isClassHeldStatus(l.teacherStatus)).length)],
    ],
    headers: [
      tx("मिति", "Date"),
      tx("घण्टी", "P"),
      tx("कक्षा · विषय · शिक्षक", "Class · Subject · Teacher"),
      tx("उपस्थित/कुल", "Present/Total"),
      tx("कक्षा समय", "Class time"),
      tx("आगमन → प्रस्थान", "Arrived → Left"),
      tx("कक्षा भित्र", "In class"),
      tx("स्थिति", "Status"),
      tx("विशेष / विषयवस्तु", "Topic / Special"),
      tx("कैफियत (Auto)", "Remark"),
    ],
    rows: filtered.map((l) => {
      const opt = optMap.get(`${l.classSubjectId}|${l.sectionId}`);
      const dur = minutesDiff(l.actualArrival, l.actualDeparture);
      const auto = computeAutoRemark(l.scheduledStart, l.scheduledEnd, l.actualArrival, l.actualDeparture, tx);
      return [
        displayDate(l.logDate, datePref),
        l.periodNo,
        `${opt?.label ?? "—"}${opt?.teacherName ? ` · ${opt.teacherName}` : ""}`,
        l.presentStudents !== null || l.totalStudents !== null
          ? `${l.presentStudents ?? "—"} / ${l.totalStudents ?? "—"}`
          : "—",
        l.scheduledStart ? `${l.scheduledStart}${l.scheduledEnd ? `–${l.scheduledEnd}` : ""}` : "—",
        `${l.actualArrival ?? "—"} → ${l.actualDeparture ?? "—"}`,
        formatDuration(dur),
        statusText(l.teacherStatus),
        [l.topicCovered, l.creativeActivities].filter(Boolean).join(" | ") || "—",
        [...auto, l.remarks].filter(Boolean).join("; ") || "—",
      ];
    }),
    signatures: [
      { role: tx("SQC प्रतिनिधि", "SQC Representative"), name: "" },
      { role: tx("विभागीय प्रमुख", "Department Head"), name: "" },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
  });

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="card space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold">{tx("फिल्टर र खोज", "Filters & search")}</div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost text-xs" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रिसेट", "Reset")}
            </button>
            <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!filtered.length} onClick={() => downloadWord(buildExport(), "sqc-detailed-report")}>
              <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> MS Word
            </button>
            <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!filtered.length} onClick={() => downloadExcel(buildExport(), "sqc-detailed-report")}>
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Excel
            </button>
            <button type="button" className="btn btn-sm whitespace-nowrap" disabled={!filtered.length} onClick={() => printOrPdf(buildExport())}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("छाप्नुहोस् / PDF", "Print / PDF")}
            </button>
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8">
          <input type="date" className="field py-1.5 text-xs" value={fromDate} onChange={(e) => setFromDate(e.target.value)} title={tx("देखि मिति", "From date")} />
          <input type="date" className="field py-1.5 text-xs" value={toDate} onChange={(e) => setToDate(e.target.value)} title={tx("सम्म मिति", "To date")} />
          <select className="field py-1.5 text-xs" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="">{tx("सबै कक्षा", "All classes")}</option>
            {classNames.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="field py-1.5 text-xs" value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
            <option value="">{tx("सबै शिक्षक", "All teachers")}</option>
            {teacherNames.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select className="field py-1.5 text-xs" value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)}>
            <option value="">{tx("सबै घण्टी", "All periods")}</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((p) => <option key={p} value={String(p)}>{`P${p}`}</option>)}
          </select>
          <select className="field py-1.5 text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{tx("सबै स्थिति", "All status")}</option>
            <option value="taught">{tx("पढाइ भयो", "Taught")}</option>
            <option value="not_taught">{tx("पढाइ भएन", "Not taught")}</option>
            <option value="substitute">{tx("वैकल्पिक", "Substitute")}</option>
            <option value="holiday">{tx("बिदा", "Holiday")}</option>
            <option value="cancelled">{tx("रद्द", "Cancelled")}</option>
          </select>
          <select className="field py-1.5 text-xs" value={heldFilter} onChange={(e) => setHeldFilter(e.target.value as "" | "yes" | "no")}>
            <option value="">{tx("कक्षा भयो?", "Class held?")}</option>
            <option value="yes">{tx("हो (पढाइ भयो)", "Yes (Held)")}</option>
            <option value="no">{tx("भएन", "No (Not held)")}</option>
          </select>
          <label className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              className="field py-1.5 pl-8 text-xs"
              placeholder={tx("खोज्नुहोस्…", "Search…")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
      </div>

      {/* Printable Official Header */}
      <div className="hidden text-center print:block">
        <div className="text-lg font-bold">{campusName}</div>
        <div className="text-sm font-semibold">{tx("विद्यार्थी गुणस्तर नियन्त्रण (SQC) प्रतिवेदन", "Student Quality Control (SQC) Report")}</div>
        <div className="text-xs text-slate-500">{tx(`कुल रेकर्ड: ${filtered.length}`, `Total records: ${filtered.length}`)}</div>
      </div>

      {/* Main Report Table */}
      <div className="card overflow-x-auto">
        {!filtered.length ? (
          <p className="py-6 text-center text-sm text-slate-500">{tx("छानिएको फिल्टर अनुसार कुनै रेकर्ड भेटिएन।", "No records match the selected filters.")}</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-2 py-2">{tx("मिति · P", "Date · P")}</th>
                <th className="px-2 py-2">{tx("कक्षा · विषय · शिक्षक", "Class · Subject · Teacher")}</th>
                <th className="px-2 py-2">{tx("उपस्थित/कुल", "Present/Total")}</th>
                <th className="px-2 py-2">{tx("कक्षा समय", "Class time")}</th>
                <th className="px-2 py-2">{tx("आगमन → प्रस्थान", "Arrived → Left")}</th>
                <th className="px-2 py-2">{tx("कक्षा भित्र", "In class")}</th>
                <th className="px-2 py-2">{tx("विशेष / विषयवस्तु", "Topic / Special")}</th>
                <th className="px-2 py-2">{tx("स्थिति", "Status")}</th>
                <th className="px-2 py-2">{tx("कैफियत", "Remark")}</th>
                <th className="px-2 py-2 print:hidden">{tx("कार्य", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((l) => {
                const opt = optMap.get(`${l.classSubjectId}|${l.sectionId}`);
                const dur = minutesDiff(l.actualArrival, l.actualDeparture);
                const autoNotes = computeAutoRemark(l.scheduledStart, l.scheduledEnd, l.actualArrival, l.actualDeparture, tx);
                const held = isClassHeldStatus(l.teacherStatus);
                return (
                  <tr
                    key={l.id}
                    onClick={() => openDetail(l)}
                    className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-indigo-50/50 dark:border-slate-800 dark:hover:bg-slate-800/40 ${!l.isActive ? "opacity-60" : ""}`}
                  >
                    <td className="px-2 py-2 whitespace-nowrap font-medium">
                      <div>{displayDate(l.logDate, datePref)}</div>
                      <span className="text-[11px] text-slate-500">{`P${l.periodNo}`}</span>
                    </td>
                    <td className="px-2 py-2">
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{opt?.label ?? "—"}</div>
                      {opt?.teacherName && <div className="text-[11px] text-slate-500">{opt.teacherName}</div>}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {l.presentStudents !== null || l.totalStudents !== null
                        ? `${l.presentStudents ?? "—"} / ${l.totalStudents ?? "—"}`
                        : "—"}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {l.scheduledStart ? `${l.scheduledStart}${l.scheduledEnd ? `–${l.scheduledEnd}` : ""}` : "—"}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {l.actualArrival ?? "—"} → {l.actualDeparture ?? "—"}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap font-medium text-indigo-700 dark:text-indigo-300">
                      {formatDuration(dur)}
                    </td>
                    <td className="px-2 py-2 max-w-[14rem]">
                      <div className="truncate">{l.topicCovered || "—"}</div>
                      {l.creativeActivities && <div className="truncate text-[11px] text-slate-500">{l.creativeActivities}</div>}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      <span className={`badge ${held ? "badge-success" : l.teacherStatus === "not_taught" ? "badge-danger" : "badge-warning"}`}>
                        {statusText(l.teacherStatus)}
                      </span>
                      {l.adminStatus && l.adminStatus !== "pending" && (
                        <div className="mt-0.5 text-[10px] text-indigo-600 dark:text-indigo-400">{adminStatusText(l.adminStatus)}</div>
                      )}
                    </td>
                    <td className="px-2 py-2 max-w-[14rem]">
                      {autoNotes.length > 0 && (
                        <div className="font-medium text-amber-700 dark:text-amber-400">{autoNotes.join("; ")}</div>
                      )}
                      {l.remarks && <div className="text-slate-600 dark:text-slate-300">{l.remarks}</div>}
                      {!autoNotes.length && !l.remarks && "—"}
                    </td>
                    <td className="px-2 py-2 print:hidden" onClick={(e) => e.stopPropagation()}>
                      <RecordActionsBar
                        compact
                        onView={() => openDetail(l)}
                        onToggleActive={
                          canManage
                            ? async () => {
                                const err = await toggleRecordActive("sqc_logs", l.id, !l.isActive);
                                if (err) toast.error(err);
                                else {
                                  toast.success(!l.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated"));
                                  await onReload();
                                }
                              }
                            : undefined
                        }
                        isActive={l.isActive}
                        onDelete={
                          canManage
                            ? async () => {
                                if (!window.confirm(tx("यो SQC अभिलेख मेटाउने?", "Delete this SQC log?"))) return;
                                const err = await deleteRecordById("sqc_logs", l.id);
                                if (err) toast.error(err);
                                else {
                                  toast.success(tx("मेटियो", "Deleted"));
                                  await onReload();
                                }
                              }
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail + Admin Response Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-700">
              <div>
                <h3 className="text-base font-semibold">
                  {optMap.get(`${selectedLog.classSubjectId}|${selectedLog.sectionId}`)?.label ?? "SQC Log"}
                </h3>
                <p className="text-xs text-slate-500">
                  {displayDate(selectedLog.logDate, datePref)} · {`P${selectedLog.periodNo}`}
                  {optMap.get(`${selectedLog.classSubjectId}|${selectedLog.sectionId}`)?.teacherName
                    ? ` · ${optMap.get(`${selectedLog.classSubjectId}|${selectedLog.sectionId}`)?.teacherName}`
                    : ""}
                </p>
              </div>
              <button type="button" className="btn-ghost p-1" onClick={() => setSelectedLog(null)}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><span className="text-xs text-slate-500">{tx("स्थिति:", "Status:")}</span> <div className="font-medium">{statusText(selectedLog.teacherStatus)}</div></div>
              <div><span className="text-xs text-slate-500">{tx("उपस्थित / कुल:", "Present / Total:")}</span> <div className="font-medium">{selectedLog.presentStudents ?? "—"} / {selectedLog.totalStudents ?? "—"}</div></div>
              <div><span className="text-xs text-slate-500">{tx("तोकिएको समय:", "Scheduled time:")}</span> <div className="font-medium">{selectedLog.scheduledStart ?? "—"}{selectedLog.scheduledEnd ? ` – ${selectedLog.scheduledEnd}` : ""}</div></div>
              <div><span className="text-xs text-slate-500">{tx("आगमन → प्रस्थान:", "Arrival → Departure:")}</span> <div className="font-medium">{selectedLog.actualArrival ?? "—"} → {selectedLog.actualDeparture ?? "—"} ({formatDuration(minutesDiff(selectedLog.actualArrival, selectedLog.actualDeparture))})</div></div>
              <div className="sm:col-span-2"><span className="text-xs text-slate-500">{tx("पढाइएको विषयवस्तु:", "Topic covered:")}</span> <div>{selectedLog.topicCovered || "—"}</div></div>
              <div className="sm:col-span-2"><span className="text-xs text-slate-500">{tx("रचनात्मक / विशेष गतिविधि:", "Creative / special activities:")}</span> <div>{selectedLog.creativeActivities || "—"}</div></div>
              <div className="sm:col-span-2">
                <span className="text-xs text-slate-500">{tx("कैफियत:", "Remark:")}</span>
                <div>
                  {[
                    ...computeAutoRemark(selectedLog.scheduledStart, selectedLog.scheduledEnd, selectedLog.actualArrival, selectedLog.actualDeparture, tx),
                    selectedLog.remarks,
                  ].filter(Boolean).join("; ") || "—"}
                </div>
              </div>
            </div>

            {canManage && (
              <div className="mt-5 space-y-3 rounded-lg border border-indigo-200 bg-indigo-50/40 p-4 dark:border-indigo-900 dark:bg-indigo-950/30">
                <h4 className="text-sm font-semibold text-indigo-800 dark:text-indigo-200">
                  {tx("प्रतिक्रिया / कारबाही अद्यावधिक", "Respond / update status")}
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-slate-600 dark:text-slate-300">{tx("प्रशासनिक स्थिति", "Admin status")}</label>
                    <select className="field mt-1 py-1.5 text-xs" value={respStatus} onChange={(e) => setRespStatus(e.target.value as SqcAdminStatus)}>
                      <option value="pending">{tx("बाँकी", "Pending")}</option>
                      <option value="noted">{tx("जानकारीमा", "Noted")}</option>
                      <option value="action_taken">{tx("कारबाही भएको", "Action taken")}</option>
                      <option value="resolved">{tx("समाधान भयो", "Resolved")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-600 dark:text-slate-300">{tx("जिम्मेवार व्यक्ति", "Responsible person")}</label>
                    <input className="field mt-1 py-1.5 text-xs" value={respPerson} onChange={(e) => setRespPerson(e.target.value)} placeholder={tx("नाम / पद", "Name / role")} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-600 dark:text-slate-300">{tx("प्रतिक्रिया / टिप्पणी", "Response note")}</label>
                    <textarea className="field mt-1 min-h-16 text-xs" value={respNote} onChange={(e) => setRespNote(e.target.value)} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-600 dark:text-slate-300">{tx("गरिएको कारबाही", "Action taken")}</label>
                    <textarea className="field mt-1 min-h-16 text-xs" value={respAction} onChange={(e) => setRespAction(e.target.value)} />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" className="btn-ghost text-xs" onClick={() => setSelectedLog(null)}>{tx("बन्द गर्नुहोस्", "Close")}</button>
                  <button type="button" className="btn text-xs" disabled={savingResp} onClick={submitResponse}>
                    <Save className="h-3.5 w-3.5" aria-hidden="true" /> {savingResp ? tx("सेभ हुँदैछ…", "Saving…") : tx("प्रतिक्रिया सेभ गर्नुहोस्", "Save response")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
