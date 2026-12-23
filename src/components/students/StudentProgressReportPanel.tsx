import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, FileSpreadsheet, FileText, Printer, UserCheck } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { displayDate, toNepaliDigits } from "../../lib/dates";
import { downloadExcel, downloadWord, type ExportTable } from "../../lib/exporters";
import { useT } from "../../lib/i18n";
import { ReportLetterhead, ReportSignatures, useReportOrg } from "../reports/ReportLetterhead";

interface CsOption {
  id: string;
  label: string;
}

interface RosterStudent {
  id: string;
  code: string;
  name: string;
  roll: string;
  sectionName: string;
  isMajor: boolean;
}

interface AssessmentRec {
  id: string;
  kind: string;
  title: string;
  assessment_date: string;
  full_marks: number;
  marks: Record<string, { score: number; comment: string }>;
}

interface SchemePartDef {
  typeCode: string;
  weight: number;
}

function gradeOf(pct: number): string {
  if (pct >= 90) return "A+";
  if (pct >= 80) return "A";
  if (pct >= 70) return "B+";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C+";
  if (pct >= 40) return "C";
  return "D";
}

/**
 * Best-practice TU/QAA Student Attendance, Activities & Marks Report:
 * - Class Summary View with KPI strip + <75% attendance warning
 * - Individual Student Progress Sheet with official letterhead, activity/assessment marks,
 *   teacher comments, editable overall comment, 3-column signatures, MS Word / Excel / Print.
 * - Attendance strictly counts ONLY diary sessions where attendance_taken = true.
 */
export default function StudentProgressReportPanel({ csOptions }: { csOptions: CsOption[] }) {
  const { tx, lang } = useT();
  const isNe = lang === "ne";
  const org = useReportOrg();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const myProfile = useAuthStore((s) => s.profile);

  const [csId, setCsId] = useState(csOptions[0]?.id ?? "");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [overallComment, setOverallComment] = useState("");
  const [loading, setLoading] = useState(false);

  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [totalSessions, setTotalSessions] = useState(0);
  const [absentCounts, setAbsentCounts] = useState<Record<string, number>>({});
  const [assessments, setAssessments] = useState<AssessmentRec[]>([]);
  const [schemeFm, setSchemeFm] = useState(40);
  const [schemeParts, setSchemeParts] = useState<SchemePartDef[]>([]);

  useEffect(() => {
    if (!csId && csOptions[0]) setCsId(csOptions[0].id);
  }, [csId, csOptions]);

  const fmtNum = (n: string | number) => (isNe ? toNepaliDigits(String(n)) : String(n));

  const loadReport = useCallback(async () => {
    if (!csId) return;
    setLoading(true);
    try {
      const csRes = await supabase.from("class_subjects").select("class_id").eq("id", csId).maybeSingle();
      const classId = (csRes.data as { class_id: string } | null)?.class_id ?? null;
      if (!classId) {
        setRoster([]);
        return;
      }

      const secsRes = await supabase.from("sections").select("id,name").eq("class_id", classId).is("archived_at", null);
      const secs = asRows<{ id: string; name: string }>(secsRes.data);
      const secNameMap = new Map(secs.map((s) => [s.id, s.name]));
      const secIds = secs.map((s) => s.id);

      const [linksRes, majorRes, diaryRes, assessRes, schRes] = await Promise.all([
        secIds.length
          ? supabase.from("section_students").select("section_id,student_id").in("section_id", secIds)
          : Promise.resolve({ data: [] }),
        supabase.from("student_subjects").select("student_id,is_major").eq("class_subject_id", csId),
        supabase.from("diary_entries").select("id").eq("class_subject_id", csId).eq("attendance_taken", true),
        supabase.from("assessments").select("id,kind,title,assessment_date,full_marks").eq("class_subject_id", csId).order("assessment_date", { ascending: true }),
        supabase.from("evaluation_schemes").select("id,full_marks").eq("class_subject_id", csId).maybeSingle(),
      ]);

      const pairs = asRows<{ section_id: string; student_id: string }>(linksRes.data);
      const stIds = [...new Set(pairs.map((p) => p.student_id))];
      const majorSet = new Set(
        asRows<{ student_id: string; is_major: boolean }>(majorRes.data)
          .filter((x) => x.is_major)
          .map((x) => x.student_id),
      );

      const stRes = stIds.length
        ? await supabase.from("students").select("id,student_code,full_name,roll_no").in("id", stIds).eq("is_active", true)
        : { data: [] };
      const secOf = new Map(pairs.map((p) => [p.student_id, p.section_id]));
      const builtRoster: RosterStudent[] = asRows<{ id: string; student_code: string; full_name: string; roll_no: string | null }>(stRes.data)
        .map((s) => ({
          id: s.id,
          code: s.student_code,
          name: s.full_name,
          roll: s.roll_no ?? "",
          sectionName: secNameMap.get(secOf.get(s.id) ?? "") ?? "",
          isMajor: majorSet.has(s.id),
        }))
        .sort((a, b) => (Number(a.roll) || 9999) - (Number(b.roll) || 9999) || a.name.localeCompare(b.name));
      setRoster(builtRoster);

      // Attendance counts strictly from attendance_taken = true diary sessions
      const entIds = asRows<{ id: string }>(diaryRes.data).map((e) => e.id);
      setTotalSessions(entIds.length);
      const absMap: Record<string, number> = {};
      if (entIds.length) {
        const attRes = await supabase.from("diary_attendance").select("student_id,present").in("diary_entry_id", entIds);
        asRows<{ student_id: string; present: boolean }>(attRes.data).forEach((r) => {
          if (!r.present) absMap[r.student_id] = (absMap[r.student_id] ?? 0) + 1;
        });
      }
      setAbsentCounts(absMap);

      // Assessments + Marks + Optional Teacher Comments
      const rawA = asRows<{ id: string; kind: string; title: string; assessment_date: string; full_marks: number | string }>(assessRes.data);
      const aIds = rawA.map((a) => a.id);
      const marksMap = new Map<string, Record<string, { score: number; comment: string }>>();
      if (aIds.length) {
        const firstM = await supabase.from("assessment_marks").select("assessment_id,student_id,marks,teacher_comment").in("assessment_id", aIds);
        let rawM: unknown = firstM.data;
        if (firstM.error) {
          const fbM = await supabase.from("assessment_marks").select("assessment_id,student_id,marks").in("assessment_id", aIds);
          rawM = fbM.data;
        }
        asRows<{ assessment_id: string; student_id: string; marks: number | string | null; teacher_comment?: string | null }>(rawM).forEach((m) => {
          if (m.marks === null || m.marks === undefined) return;
          const bucket = marksMap.get(m.assessment_id) ?? {};
          bucket[m.student_id] = { score: Number(m.marks), comment: m.teacher_comment ?? "" };
          marksMap.set(m.assessment_id, bucket);
        });
      }
      setAssessments(
        rawA.map((a) => ({
          id: a.id,
          kind: a.kind,
          title: a.title || a.kind,
          assessment_date: a.assessment_date,
          full_marks: Number(a.full_marks) || 0,
          marks: marksMap.get(a.id) ?? {},
        })),
      );

      // Scheme
      const sch = schRes.data as { id: string; full_marks: number | string } | null;
      setSchemeFm(sch ? Number(sch.full_marks) : 40);
      if (sch) {
        const pRes = await supabase.from("evaluation_parts").select("type_code,weight,sort_order").eq("scheme_id", sch.id).order("sort_order");
        setSchemeParts(asRows<{ type_code: string; weight: number | string }>(pRes.data).map((p) => ({ typeCode: p.type_code, weight: Number(p.weight) })));
      } else {
        setSchemeParts([]);
      }
    } finally {
      setLoading(false);
    }
  }, [csId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const computeStudentStats = useCallback(
    (s: RosterStudent) => {
      const absent = absentCounts[s.id] ?? 0;
      const present = Math.max(0, totalSessions - absent);
      const attPct = totalSessions > 0 ? Math.round((present / totalSessions) * 100) : null;

      const ratios: number[] = [];
      assessments.forEach((a) => {
        const m = a.marks[s.id];
        if (m && a.full_marks > 0) ratios.push(Math.min(1, m.score / a.full_marks));
      });
      const avgPct = ratios.length ? Math.round((ratios.reduce((x, y) => x + y, 0) / ratios.length) * 100) : null;

      const partScores: Record<string, number | null> = {};
      let schemeTotal = 0;
      schemeParts.forEach((p) => {
        if (p.typeCode === "attendance") {
          const val = attPct !== null ? (attPct / 100) * p.weight : null;
          partScores[p.typeCode] = val;
          if (val !== null) schemeTotal += val;
        } else {
          const pRatios: number[] = [];
          assessments
            .filter((a) => a.kind === p.typeCode && a.full_marks > 0)
            .forEach((a) => {
              const m = a.marks[s.id];
              if (m) pRatios.push(Math.min(1, m.score / a.full_marks));
            });
          const val = pRatios.length ? (pRatios.reduce((x, y) => x + y, 0) / pRatios.length) * p.weight : null;
          partScores[p.typeCode] = val;
          if (val !== null) schemeTotal += val;
        }
      });

      const pctForGrade = schemeParts.length > 0 && schemeFm > 0 ? (schemeTotal / schemeFm) * 100 : avgPct;
      return {
        present,
        absent,
        attPct,
        lowAtt: attPct !== null && attPct < 75,
        avgPct,
        partScores,
        schemeTotal,
        grade: pctForGrade !== null ? gradeOf(pctForGrade) : "—",
      };
    },
    [absentCounts, totalSessions, assessments, schemeParts, schemeFm],
  );

  const summaryRows = useMemo(() => roster.map((s) => ({ student: s, stats: computeStudentStats(s) })), [roster, computeStudentStats]);
  const selectedEntry = summaryRows.find((r) => r.student.id === selectedStudentId) ?? null;

  const kpis = useMemo(() => {
    const withAtt = summaryRows.filter((r) => r.stats.attPct !== null);
    const avgAtt = withAtt.length ? Math.round(withAtt.reduce((a, b) => a + (b.stats.attPct ?? 0), 0) / withAtt.length) : 0;
    const lowCount = summaryRows.filter((r) => r.stats.lowAtt).length;
    const withAvg = summaryRows.filter((r) => r.stats.avgPct !== null);
    const avgScore = withAvg.length ? Math.round(withAvg.reduce((a, b) => a + (b.stats.avgPct ?? 0), 0) / withAvg.length) : 0;
    return { total: summaryRows.length, avgAtt, lowCount, avgScore };
  }, [summaryRows]);

  const campusName = org ? (isNe ? org.name || org.name_en || "" : org.name_en || org.name || "") : "";
  const campusAddress = org ? (isNe ? org.address || org.address_en || "" : org.address_en || org.address || "") : "";
  const csLabel = csOptions.find((o) => o.id === csId)?.label ?? "";

  const buildExport = (): ExportTable => {
    const common = {
      campus: campusName,
      campusAddress,
      campusPhone: org?.phone || undefined,
      campusEmail: org?.email || undefined,
      campusWebsite: org?.website || undefined,
      campusLogo: org?.logo_url || undefined,
      lang,
      signatures: [
        { role: tx("कक्षा शिक्षक", "Class Teacher"), name: myProfile?.fullName || "" },
        { role: tx("विभागीय प्रमुख", "Head of Department"), name: "" },
        { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name || "" },
      ],
    };

    if (selectedEntry) {
      const { student, stats } = selectedEntry;
      return {
        ...common,
        title: tx("विद्यार्थी प्रगति तथा गतिविधि प्रतिवेदन", "Student Progress & Activity Report"),
        meta: [
          [tx("विद्यार्थी", "Student"), `${student.name} (${student.code})`],
          [tx("रोल / सेक्सन", "Roll / Section"), `${student.roll || "—"} · ${student.sectionName || "—"}`],
          [tx("विषय", "Subject"), csLabel],
          [tx("हाजिरी", "Attendance"), totalSessions > 0 ? `${stats.present}/${totalSessions} (${stats.attPct}%)` : "—"],
        ],
        headers: [tx("मिति", "Date"), tx("प्रकार", "Type"), tx("शीर्षक", "Title"), tx("प्राप्ताङ्क", "Marks"), tx("प्रतिशत", "%"), tx("शिक्षकको टिप्पणी", "Teacher Comment")],
        rows: assessments.map((a) => {
          const m = a.marks[student.id];
          const pctVal = m && a.full_marks > 0 ? `${Math.round((m.score / a.full_marks) * 100)}%` : "—";
          return [displayDate(a.assessment_date, datePref), a.kind, a.title, m ? `${m.score}/${a.full_marks}` : "—", pctVal, m?.comment || "—"];
        }),
        footer: overallComment ? `${tx("समग्र टिप्पणी", "Overall Comment")}: ${overallComment}` : undefined,
      };
    }

    return {
      ...common,
      title: tx("कक्षागत विद्यार्थी हाजिरी, गतिविधि र मूल्याङ्कन सारांश", "Class Student Attendance & Marks Summary"),
      meta: [
        [tx("विषय", "Subject"), csLabel],
        [tx("हाजिरी लिइएको कक्षा", "Counted Sessions"), fmtNum(totalSessions)],
      ],
      headers: [tx("रोल", "Roll"), tx("विद्यार्थी", "Student"), tx("Major", "Major"), tx("हाजिरी", "Attendance"), tx("अवस्था", "Status"), tx("मूल्याङ्कन औसत", "Avg %"), tx("कुल अङ्क", "Total"), tx("ग्रेड", "Grade")],
      rows: summaryRows.map(({ student, stats }) => [
        student.roll || "—",
        student.name,
        student.isMajor ? tx("Major", "Major") : "—",
        stats.attPct !== null ? `${stats.present}/${totalSessions} (${stats.attPct}%)` : "—",
        stats.lowAtt ? tx("कम हाजिरी", "Low Attendance") : tx("नियमित", "Regular"),
        stats.avgPct !== null ? `${stats.avgPct}%` : "—",
        schemeParts.length ? `${stats.schemeTotal.toFixed(1)}/${schemeFm}` : "—",
        stats.grade,
      ]),
    };
  };

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="card page-toolbar p-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <select className="field w-full sm:w-64" value={csId} onChange={(e) => { setCsId(e.target.value); setSelectedStudentId(""); }}>
            {csOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <select className="field w-full sm:w-56" value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)}>
            <option value="">{tx("सबै विद्यार्थी (सारांश)", "All Students (Summary)")}</option>
            {roster.map((s) => (
              <option key={s.id} value={s.id}>{s.roll ? `${s.roll}. ` : ""}{s.name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn-ghost btn-sm" disabled={!roster.length} onClick={() => downloadWord(buildExport(), selectedEntry ? `student-${selectedEntry.student.code}` : "student-summary-report")}>
            <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> MS Word
          </button>
          <button type="button" className="btn-ghost btn-sm" disabled={!roster.length} onClick={() => downloadExcel(buildExport(), selectedEntry ? `student-${selectedEntry.student.code}` : "student-summary-report")}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Excel
          </button>
          <button type="button" className="btn btn-sm" disabled={!roster.length} onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      {!selectedEntry && !loading && roster.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 print:hidden">
          <div className="card p-3">
            <p className="text-[11px] font-medium text-slate-500">{tx("कुल विद्यार्थी", "Total Students")}</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900 num dark:text-slate-100">{fmtNum(kpis.total)}</p>
          </div>
          <div className="card p-3">
            <p className="text-[11px] font-medium text-slate-500">{tx("औसत हाजिरी", "Avg Attendance")}</p>
            <p className="mt-0.5 text-lg font-bold text-indigo-700 num dark:text-indigo-300">{totalSessions > 0 ? `${fmtNum(kpis.avgAtt)}%` : "—"}</p>
          </div>
          <div className="card p-3">
            <p className="text-[11px] font-medium text-slate-500">{tx("कम हाजिरी (<७५%)", "Low Attendance (<75%)")}</p>
            <p className="mt-0.5 text-lg font-bold text-rose-600 num">{fmtNum(kpis.lowCount)}</p>
          </div>
          <div className="card p-3">
            <p className="text-[11px] font-medium text-slate-500">{tx("मूल्याङ्कन औसत", "Avg Assessment")}</p>
            <p className="mt-0.5 text-lg font-bold text-emerald-700 num dark:text-emerald-300">{assessments.length > 0 ? `${fmtNum(kpis.avgScore)}%` : "—"}</p>
          </div>
        </div>
      )}

      {loading && <div className="card text-xs text-slate-500">{tx("प्रतिवेदन लोड हुँदैछ…", "Loading report…")}</div>}

      {/* Official Report Sheet */}
      {!loading && roster.length > 0 && (
        <article
          className={`print-sheet report-sheet rounded-2xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white p-4 text-slate-900 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none ${isNe ? "report-ne" : "report-en"}`}
          data-lang={lang}
        >
          <ReportLetterhead
            campusName={campusName || tx("क्याम्पसको नाम", "Campus Name")}
            campusAddress={campusAddress || undefined}
            campusPhone={org?.phone || undefined}
            campusEmail={org?.email || undefined}
            campusWebsite={org?.website || undefined}
            campusLogo={org?.logo_url || undefined}
            title={
              selectedEntry
                ? tx("विद्यार्थी प्रगति तथा गतिविधि प्रतिवेदन", "Student Progress & Activity Report")
                : tx("कक्षागत विद्यार्थी हाजिरी, गतिविधि र मूल्याङ्कन सारांश", "Class Student Attendance, Activities & Marks Summary")
            }
          />

          {!selectedEntry ? (
            <div className="overflow-x-auto">
              <table className={`report-tbl ${isNe ? "text-[14px]" : "text-xs"}`}>
                <thead>
                  <tr>
                    <th className="px-2 py-1.5 text-center w-12">{tx("रोल", "Roll")}</th>
                    <th className="px-2 py-1.5 text-left">{tx("विद्यार्थीको नाम", "Student Name")}</th>
                    <th className="px-2 py-1.5 text-center">{tx("हाजिरी", "Attendance")}</th>
                    <th className="px-2 py-1.5 text-center">{tx("अवस्था", "Status")}</th>
                    <th className="px-2 py-1.5 text-center">{tx("मूल्याङ्कन औसत", "Avg %")}</th>
                    <th className="px-2 py-1.5 text-center">{tx("आन्तरिक कुल", "Scheme Total")}</th>
                    <th className="px-2 py-1.5 text-center">{tx("ग्रेड", "Grade")}</th>
                    <th className="px-2 py-1.5 text-center print:hidden">{tx("विवरण", "View")}</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map(({ student, stats }) => (
                    <tr key={student.id} className={stats.lowAtt ? "report-row-holiday" : "odd:bg-white even:bg-slate-50/50"}>
                      <td className="px-2 py-1.5 text-center num font-semibold">{student.roll ? fmtNum(student.roll) : "—"}</td>
                      <td className="px-2 py-1.5 font-semibold">
                        {student.name}
                        {student.isMajor && <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 print:hidden">Major</span>}
                      </td>
                      <td className="px-2 py-1.5 text-center num">
                        {stats.attPct !== null ? `${fmtNum(stats.present)}/${fmtNum(totalSessions)} (${fmtNum(stats.attPct)}%)` : "—"}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {stats.lowAtt ? (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-bold">
                            <AlertTriangle className="h-3 w-3 print:hidden" aria-hidden="true" />
                            {tx("कम हाजिरी", "Low Att.")}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">{totalSessions > 0 ? tx("नियमित", "Regular") : "—"}</span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-center num">{stats.avgPct !== null ? `${fmtNum(stats.avgPct)}%` : "—"}</td>
                      <td className="px-2 py-1.5 text-center num font-semibold">
                        {schemeParts.length > 0 ? `${fmtNum(stats.schemeTotal.toFixed(1))}/${fmtNum(schemeFm)}` : "—"}
                      </td>
                      <td className="px-2 py-1.5 text-center font-bold">{stats.grade}</td>
                      <td className="px-2 py-1.5 text-center print:hidden">
                        <button type="button" className="btn-action-view" onClick={() => setSelectedStudentId(student.id)}>
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" /> {tx("व्यक्तिगत", "Profile")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-[11px] text-slate-600">
                {tx("नोट: हाजिरी केवल दैनिक डायरीमा विद्यार्थी हाजिरी लिइएका कक्षाबाट मात्र गणना गरिएको छ। ७५% भन्दा कम हाजिरी रातोमा चिन्ह लगाइन्छ।", "Note: Attendance is strictly calculated from diary sessions where student attendance was taken. Below 75% is highlighted in red.")}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Individual Student Meta Strip */}
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs sm:grid-cols-4">
                <div><span className="text-slate-500">{tx("नाम:", "Name:")}</span> <strong>{selectedEntry.student.name}</strong></div>
                <div><span className="text-slate-500">{tx("रोल / कोड:", "Roll / Code:")}</span> <strong className="num">{selectedEntry.student.roll || "—"} · {selectedEntry.student.code}</strong></div>
                <div><span className="text-slate-500">{tx("विषय:", "Subject:")}</span> <strong>{csLabel}</strong></div>
                <div>
                  <span className="text-slate-500">{tx("हाजिरी:", "Attendance:")}</span>{" "}
                  <strong className={selectedEntry.stats.lowAtt ? "text-rose-700" : "text-emerald-700"}>
                    {selectedEntry.stats.attPct !== null
                      ? `${fmtNum(selectedEntry.stats.present)}/${fmtNum(totalSessions)} (${fmtNum(selectedEntry.stats.attPct)}%)`
                      : "—"}
                  </strong>
                </div>
              </div>

              {/* Assessment & Activity Marks Table */}
              <div>
                <h3 className="mb-1.5 font-bold underline">{tx("मूल्याङ्कन तथा गतिविधि विवरण (अङ्क र टिप्पणीसहित)", "Assessments & Activities (Marks & Teacher Comments)")}</h3>
                {assessments.length === 0 ? (
                  <p className="text-xs text-slate-500">{tx("यस विषयमा अझै कुनै मूल्याङ्कन प्रविष्टि छैन।", "No assessments recorded for this subject yet.")}</p>
                ) : (
                  <table className={`report-tbl ${isNe ? "text-[14px]" : "text-xs"}`}>
                    <thead>
                      <tr>
                        <th className="px-2 py-1.5 text-left whitespace-nowrap">{tx("मिति", "Date")}</th>
                        <th className="px-2 py-1.5 text-left">{tx("प्रकार", "Type")}</th>
                        <th className="px-2 py-1.5 text-left">{tx("शीर्षक", "Title")}</th>
                        <th className="px-2 py-1.5 text-center">{tx("प्राप्ताङ्क", "Marks")}</th>
                        <th className="px-2 py-1.5 text-center">%</th>
                        <th className="px-2 py-1.5 text-left">{tx("शिक्षकको टिप्पणी", "Teacher Comment")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assessments.map((a) => {
                        const m = a.marks[selectedEntry.student.id];
                        const pctVal = m && a.full_marks > 0 ? Math.round((m.score / a.full_marks) * 100) : null;
                        return (
                          <tr key={a.id} className="odd:bg-white even:bg-slate-50/50">
                            <td className="px-2 py-1.5 whitespace-nowrap num">{displayDate(a.assessment_date, datePref)}</td>
                            <td className="px-2 py-1.5">{a.kind}</td>
                            <td className="px-2 py-1.5 font-semibold">{a.title}</td>
                            <td className="px-2 py-1.5 text-center num">{m ? `${fmtNum(m.score)}/${fmtNum(a.full_marks)}` : "—"}</td>
                            <td className="px-2 py-1.5 text-center num">{pctVal !== null ? `${fmtNum(pctVal)}%` : "—"}</td>
                            <td className="px-2 py-1.5">{m?.comment || "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Overall Teacher Comment (Editable before print/export) */}
              <div className="space-y-1">
                <h3 className="font-bold underline">{tx("शिक्षकको समग्र टिप्पणी", "Overall Teacher Comment")}</h3>
                <textarea
                  rows={2}
                  className="field print:hidden"
                  value={overallComment}
                  onChange={(e) => setOverallComment(e.target.value)}
                  placeholder={tx("प्रिन्ट वा Word/Excel मा देखाउने समग्र टिप्पणी लेख्नुहोस्…", "Write an overall comment for print / Word / Excel…")}
                />
                <p className="hidden text-xs whitespace-pre-wrap print:block">{overallComment || "—"}</p>
              </div>
            </div>
          )}

          <ReportSignatures
            signatures={[
              { role: tx("कक्षा शिक्षक", "Class Teacher"), name: myProfile?.fullName || "" },
              { role: tx("विभागीय प्रमुख", "Head of Department"), name: "" },
              { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name || "" },
            ]}
          />
        </article>
      )}
    </div>
  );
}
