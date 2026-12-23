import { useCallback, useEffect, useMemo, useState } from "react";
import { FileText, FileSpreadsheet, Printer, RotateCcw, Search, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";
import { supabase } from "../lib/supabase";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { downloadWord, downloadExcel, printOrPdf, type ExportTable } from "../lib/exporters";
import { formatDuration, isClassHeldStatus, minutesDiff } from "../lib/sqcHelpers";
import { useReportOrg } from "../components/reports/ReportLetterhead";

type MatchStatus = "matched" | "mismatch" | "missing_diary" | "missing_sqc";

interface ComparisonRow {
  key: string;
  date: string;
  classSubjectId: string;
  className: string;
  subjectName: string;
  teacherName: string;
  sqcCount: number;
  sqcHeld: boolean | null;
  sqcPeriod: number | null;
  sqcTime: string;
  sqcDuration: string;
  sqcTopic: string;
  sqcRemarks: string;
  diaryCount: number;
  diaryLh: number;
  diaryTopic: string;
  matchStatus: MatchStatus;
}

interface RawSqc {
  id: string;
  class_subject_id: string;
  log_date: string;
  period_no: number;
  teacher_status: string;
  actual_arrival: string | null;
  actual_departure: string | null;
  topic_covered: string;
  remarks: string;
}

interface RawDiary {
  id: string;
  class_subject_id: string;
  entry_date: string;
  lh: number | null;
  topic: string;
  teacher_user_id: string | null;
}

export default function SqcTeacherComparison() {
  const { tx, lang, pick } = useT();
  const org = useReportOrg();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | MatchStatus>("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ComparisonRow[]>([]);

  const load = useCallback(async () => {
    if (!orgId) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let sqcQuery = supabase
        .from("sqc_logs")
        .select("id,class_subject_id,log_date,period_no,teacher_status,actual_arrival,actual_departure,topic_covered,remarks")
        .eq("org_id", orgId)
        .order("log_date", { ascending: false })
        .limit(500);
      let diaryQuery = supabase
        .from("diary_entries")
        .select("id,class_subject_id,entry_date,lh,topic,teacher_user_id")
        .eq("org_id", orgId)
        .order("entry_date", { ascending: false })
        .limit(500);

      if (fromDate) {
        sqcQuery = sqcQuery.gte("log_date", fromDate);
        diaryQuery = diaryQuery.gte("entry_date", fromDate);
      }
      if (toDate) {
        sqcQuery = sqcQuery.lte("log_date", toDate);
        diaryQuery = diaryQuery.lte("entry_date", toDate);
      }

      const [sqcRes, diaryRes, csRes] = await Promise.all([
        sqcQuery,
        diaryQuery,
        supabase
          .from("class_subjects")
          .select("id,teacher_user_id,classes(name),subjects(name)")
          .eq("org_id", orgId),
      ]);

      if (sqcRes.error) throw sqcRes.error;
      if (diaryRes.error) throw diaryRes.error;

      const rawCs = asRows<{
        id: string;
        teacher_user_id: string | null;
        classes: { name: string } | { name: string }[] | null;
        subjects: { name: string } | { name: string }[] | null;
      }>(csRes.data);

      const csMeta = new Map<string, { className: string; subjectName: string }>();
      rawCs.forEach((cs) => {
        const cls = Array.isArray(cs.classes) ? cs.classes[0]?.name ?? "" : cs.classes?.name ?? "";
        const sub = Array.isArray(cs.subjects) ? cs.subjects[0]?.name ?? "" : cs.subjects?.name ?? "";
        csMeta.set(cs.id, { className: cls, subjectName: sub });
      });

      const teacherIds = Array.from(
        new Set(rawCs.map((c) => c.teacher_user_id).filter((id): id is string => Boolean(id))),
      );
      const profMap = new Map<string, string>();
      if (teacherIds.length > 0) {
        const profRes = await supabase.from("profiles").select("id,full_name").in("id", teacherIds);
        asRows<{ id: string; full_name: string | null }>(profRes.data).forEach((pr) => {
          if (pr.full_name) profMap.set(pr.id, pr.full_name);
        });
      }

      const teacherMap = new Map<string, string>();
      rawCs.forEach((cs) => {
        if (cs.teacher_user_id && profMap.has(cs.teacher_user_id)) {
          teacherMap.set(cs.id, profMap.get(cs.teacher_user_id) ?? "");
        }
      });

      const map = new Map<string, { sqc: RawSqc[]; diary: RawDiary[]; date: string; csId: string }>();
      asRows<RawSqc>(sqcRes.data).forEach((s) => {
        const key = `${s.log_date}|${s.class_subject_id}`;
        const bucket = map.get(key) ?? { sqc: [], diary: [], date: s.log_date, csId: s.class_subject_id };
        bucket.sqc.push(s);
        map.set(key, bucket);
      });
      asRows<RawDiary>(diaryRes.data).forEach((d) => {
        const key = `${d.entry_date}|${d.class_subject_id}`;
        const bucket = map.get(key) ?? { sqc: [], diary: [], date: d.entry_date, csId: d.class_subject_id };
        bucket.diary.push(d);
        map.set(key, bucket);
      });

      const merged: ComparisonRow[] = [];
      map.forEach((b, key) => {
        const meta = csMeta.get(b.csId) ?? { className: "—", subjectName: "—" };
        const teacherName = teacherMap.get(b.csId) ?? "";
        const firstSqc = b.sqc[0];
        const sqcHeld = firstSqc ? isClassHeldStatus(firstSqc.teacher_status) : null;
        const diaryLh = b.diary.reduce((sum, d) => sum + (Number(d.lh) || 0), 0);

        let matchStatus: MatchStatus = "matched";
        if (b.sqc.length > 0 && b.diary.length === 0) {
          matchStatus = sqcHeld ? "missing_diary" : "matched";
        } else if (b.sqc.length === 0 && b.diary.length > 0) {
          matchStatus = "missing_sqc";
        } else if (b.sqc.length > 0 && b.diary.length > 0) {
          matchStatus = sqcHeld ? "matched" : "mismatch";
        }

        const dur = firstSqc ? minutesDiff(firstSqc.actual_arrival, firstSqc.actual_departure) : null;

        merged.push({
          key,
          date: b.date,
          classSubjectId: b.csId,
          className: meta.className,
          subjectName: meta.subjectName,
          teacherName,
          sqcCount: b.sqc.length,
          sqcHeld,
          sqcPeriod: firstSqc?.period_no ?? null,
          sqcTime: firstSqc ? `${firstSqc.actual_arrival ?? "—"} → ${firstSqc.actual_departure ?? "—"}` : "—",
          sqcDuration: formatDuration(dur),
          sqcTopic: b.sqc.map((s) => s.topic_covered).filter(Boolean).join("; "),
          sqcRemarks: b.sqc.map((s) => s.remarks).filter(Boolean).join("; "),
          diaryCount: b.diary.length,
          diaryLh,
          diaryTopic: b.diary.map((d) => d.topic).filter(Boolean).join("; "),
          matchStatus,
        });
      });

      merged.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.className.localeCompare(b.className)));
      setRows(merged);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const classOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.className))).sort(), [rows]);
  const teacherOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.teacherName).filter(Boolean))).sort(), [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (classFilter && r.className !== classFilter) return false;
      if (teacherFilter && r.teacherName !== teacherFilter) return false;
      if (statusFilter && r.matchStatus !== statusFilter) return false;
      if (q) {
        const hay = [r.className, r.subjectName, r.teacherName, r.sqcTopic, r.diaryTopic, r.sqcRemarks].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, classFilter, teacherFilter, statusFilter, search]);

  const kpis = useMemo(() => {
    return {
      total: filtered.length,
      matched: filtered.filter((r) => r.matchStatus === "matched").length,
      mismatch: filtered.filter((r) => r.matchStatus === "mismatch").length,
      missingDiary: filtered.filter((r) => r.matchStatus === "missing_diary").length,
      missingSqc: filtered.filter((r) => r.matchStatus === "missing_sqc").length,
    };
  }, [filtered]);

  const badgeLabel = (s: MatchStatus) =>
    ({
      matched: tx("मिलेको", "Matched"),
      mismatch: tx("फरक (नपढाइएको vs डायरी)", "Mismatch"),
      missing_diary: tx("डायरी नभरिएको", "Missing Diary"),
      missing_sqc: tx("SQC नभरिएको", "Missing SQC"),
    })[s];

  const exportData = (): ExportTable => ({
    title: tx("SQC रिपोर्ट बनाम शिक्षक डायरी तुलना प्रतिवेदन", "SQC Report vs Teacher Diary Comparison"),
    campus: org ? pick(org.name, org.name_en) : campusName,
    campusAddress: org ? pick(org.address ?? "", org.address_en) : "",
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    lang,
    meta: [
      [tx("कुल पङ्क्ति", "Total rows"), String(kpis.total)],
      [tx("मिलेको", "Matched"), String(kpis.matched)],
      [tx("फरक", "Mismatch"), String(kpis.mismatch)],
      [tx("डायरी नभरिएको", "Missing diary"), String(kpis.missingDiary)],
      [tx("SQC नभरिएको", "Missing SQC"), String(kpis.missingSqc)],
    ],
    headers: [
      tx("मिति", "Date"),
      tx("कक्षा · विषय · शिक्षक", "Class · Subject · Teacher"),
      tx("SQC अवस्था", "SQC held?"),
      tx("SQC समय / अवधि", "SQC time / duration"),
      tx("SQC विषयवस्तु", "SQC topic"),
      tx("डायरी (LH)", "Diary LH"),
      tx("डायरी विषयवस्तु", "Diary topic"),
      tx("तुलना नतिजा", "Match status"),
    ],
    rows: filtered.map((r) => [
      displayDate(r.date, datePref),
      `${r.className} · ${r.subjectName}${r.teacherName ? ` · ${r.teacherName}` : ""}`,
      r.sqcCount ? (r.sqcHeld ? tx("पढाइ भयो", "Held") : tx("भएन", "Not held")) : "—",
      r.sqcCount ? `${r.sqcTime} (${r.sqcDuration})` : "—",
      r.sqcTopic || "—",
      r.diaryCount ? `${r.diaryLh} LH` : "—",
      r.diaryTopic || "—",
      badgeLabel(r.matchStatus),
    ]),
    signatures: [
      { role: tx("तयार गर्ने", "Prepared By"), name: "" },
      { role: tx("विभागीय प्रमुख", "Department Head"), name: "" },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{tx("SQC रिपोर्ट बनाम शिक्षक डायरी तुलना", "SQC vs Teacher Diary Comparison")}</h1>
          <p className="helper mt-1">
            {tx("विद्यार्थी (SQC) को कक्षा अनुगमन रिपोर्ट र शिक्षकले भरेको दैनिक डायरी सँगसँगै दाँजेर हेर्नुहोस्।", "Compare student SQC monitoring logs side-by-side with teacher daily diary entries.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!filtered.length} onClick={() => downloadWord(exportData(), "sqc-vs-teacher-diary")}>
            <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> MS Word
          </button>
          <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!filtered.length} onClick={() => downloadExcel(exportData(), "sqc-vs-teacher-diary")}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Excel
          </button>
          <button type="button" className="btn btn-sm whitespace-nowrap" disabled={!filtered.length} onClick={() => printOrPdf(exportData())}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("छाप्नुहोस् / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("कुल तुलना", "Total")}</div>
          <div className="mt-1 text-2xl font-semibold">{kpis.total}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("मिलेको", "Matched")}</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700">{kpis.matched}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("फरक (Mismatch)", "Mismatch")}</div>
          <div className="mt-1 text-2xl font-semibold text-rose-700">{kpis.mismatch}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("डायरी नभरिएको", "Missing Diary")}</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700">{kpis.missingDiary}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-xs text-slate-500">{tx("SQC नभरिएको", "Missing SQC")}</div>
          <div className="mt-1 text-2xl font-semibold text-slate-600 dark:text-slate-300">{kpis.missingSqc}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="card grid gap-2 sm:grid-cols-2 md:grid-cols-6 print:hidden">
        <input type="date" className="field py-1.5 text-xs" value={fromDate} onChange={(e) => setFromDate(e.target.value)} title={tx("देखि मिति", "From date")} />
        <input type="date" className="field py-1.5 text-xs" value={toDate} onChange={(e) => setToDate(e.target.value)} title={tx("सम्म मिति", "To date")} />
        <select className="field py-1.5 text-xs" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
          <option value="">{tx("सबै कक्षा", "All classes")}</option>
          {classOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="field py-1.5 text-xs" value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
          <option value="">{tx("सबै शिक्षक", "All teachers")}</option>
          {teacherOptions.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="field py-1.5 text-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | MatchStatus)}>
          <option value="">{tx("सबै अवस्था", "All match status")}</option>
          <option value="matched">{tx("मिलेको", "Matched")}</option>
          <option value="mismatch">{tx("फरक", "Mismatch")}</option>
          <option value="missing_diary">{tx("डायरी नभरिएको", "Missing Diary")}</option>
          <option value="missing_sqc">{tx("SQC नभरिएको", "Missing SQC")}</option>
        </select>
        <div className="flex gap-1.5">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input className="field py-1.5 pl-8 text-xs" placeholder={tx("खोज्नुहोस्…", "Search…")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn-ghost px-2 py-1 text-xs"
            onClick={() => { setFromDate(""); setToDate(""); setClassFilter(""); setTeacherFilter(""); setStatusFilter(""); setSearch(""); }}
            title={tx("रिसेट", "Reset")}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {error && <div className="card text-sm text-red-700">{error}</div>}

      <div className="card overflow-x-auto">
        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>
        ) : !filtered.length ? (
          <p className="py-6 text-center text-sm text-slate-500">{tx("तुलना गर्न मिल्ने रेकर्ड भेटिएन।", "No records found for comparison.")}</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                <th className="px-2.5 py-2">{tx("मिति · P", "Date · P")}</th>
                <th className="px-2.5 py-2">{tx("कक्षा · विषय · शिक्षक", "Class · Subject · Teacher")}</th>
                <th className="px-2.5 py-2">{tx("SQC रिपोर्ट (विद्यार्थी)", "SQC report (Student)")}</th>
                <th className="px-2.5 py-2">{tx("शिक्षक डायरी", "Teacher diary")}</th>
                <th className="px-2.5 py-2">{tx("तुलना नतिजा", "Match status")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.key} className="border-b border-slate-100 align-top dark:border-slate-800">
                  <td className="px-2.5 py-2 whitespace-nowrap font-medium">
                    <div>{displayDate(r.date, datePref)}</div>
                    {r.sqcPeriod && <span className="text-[11px] text-slate-500">{`P${r.sqcPeriod}`}</span>}
                  </td>
                  <td className="px-2.5 py-2">
                    <div className="font-semibold">{`${r.className} · ${r.subjectName}`}</div>
                    {r.teacherName && <div className="text-[11px] text-slate-500">{r.teacherName}</div>}
                  </td>
                  <td className="px-2.5 py-2">
                    {r.sqcCount ? (
                      <div className="space-y-0.5">
                        <div>
                          <span className={`font-semibold ${r.sqcHeld ? "text-emerald-700" : "text-rose-700"}`}>
                            {r.sqcHeld ? tx("पढाइ भयो", "Held") : tx("पढाइ भएन", "Not held")}
                          </span>
                          <span className="ml-1.5 text-slate-500">{r.sqcTime} ({r.sqcDuration})</span>
                        </div>
                        {r.sqcTopic && <div className="text-slate-700 dark:text-slate-300">{r.sqcTopic}</div>}
                        {r.sqcRemarks && <div className="text-[11px] text-amber-700">{r.sqcRemarks}</div>}
                      </div>
                    ) : (
                      <span className="text-slate-400">{tx("SQC रेकर्ड छैन", "No SQC log")}</span>
                    )}
                  </td>
                  <td className="px-2.5 py-2">
                    {r.diaryCount ? (
                      <div className="space-y-0.5">
                        <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                          {tx(`भरिएको (${r.diaryLh} LH)`, `Logged (${r.diaryLh} LH)`)}
                        </div>
                        {r.diaryTopic && <div className="text-slate-700 dark:text-slate-300">{r.diaryTopic}</div>}
                      </div>
                    ) : (
                      <span className="text-slate-400">{tx("डायरी भरिएको छैन", "Not logged")}</span>
                    )}
                  </td>
                  <td className="px-2.5 py-2 whitespace-nowrap">
                    {r.matchStatus === "matched" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {badgeLabel(r.matchStatus)}
                      </span>
                    )}
                    {r.matchStatus === "mismatch" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> {badgeLabel(r.matchStatus)}
                      </span>
                    )}
                    {r.matchStatus === "missing_diary" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {badgeLabel(r.matchStatus)}
                      </span>
                    )}
                    {r.matchStatus === "missing_sqc" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {badgeLabel(r.matchStatus)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
