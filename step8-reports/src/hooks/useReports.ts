import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { adIsoToBs, bsToAdIso } from "../lib/dates";
import { addDays, todayIso } from "../lib/calendarDays";
import { weightedAttendance, pct, progressPct } from "../lib/reportMath";

/** प्रतिवेदन डाटा (read-only). RLS ले HOD/Admin/SuperAdmin को दायरा नियन्त्रण गर्छ। */

export type Period = "month" | "year";

export interface ReportFilters {
  /* "" = active year */
  yearId: string;
  /* month = BS month, year = full academic year */
  period: Period;
  /* BS month "YYYY-MM" */
  bsYm: string;
  deptId: string;
  subjectId: string;
  teacherId: string;
}

export interface ReportRow {
  key: string;
  teacherId: string;
  teacherName: string;
  deptName: string;
  subjectName: string;
  className: string;
  lhPlanned: number;
  lhDone: number;
  attendancePct: number | null;
  plansTotal: number;
  plansApproved: number;
  approvedPct: number | null;
  progress: number;
}

export interface ReportKpis {
  totalClasses: number;
  avgAttendance: number | null;
  approvedPct: number | null;
  activeTeachers: number;
}

interface Opt { id: string; label: string }

const curBsYm = (): string => {
  const [y, m] = adIsoToBs(todayIso()).split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}`;
};

/** BS "YYYY-MM" → AD दायरा (from, to) */
export function bsMonthRange(ym: string): { from: string; to: string } {
  const [y, m] = ym.split("-").map(Number);
  const nm = m === 12 ? 1 : m + 1;
  const ny = m === 12 ? y + 1 : y;
  const from = bsToAdIso(y, m, 1);
  const to = addDays(bsToAdIso(ny, nm, 1), -1);
  return { from, to };
}

export const DEFAULT_FILTERS: ReportFilters = { yearId: "", period: "month", bsYm: curBsYm(), deptId: "", subjectId: "", teacherId: "" };

/** शैक्षिक वर्षभित्रका BS महिना (YYYY-MM), क्रमानुसार */
export function listBsMonths(startAd: string, endAd: string): string[] {
  const out: string[] = [];
  let d = startAd;
  while (d <= endAd) {
    const [y, m] = adIsoToBs(d).split("-").map(Number);
    const ym = `${y}-${String(m).padStart(2, "0")}`;
    if (!out.includes(ym)) out.push(ym);
    d = addDays(d, 7);
  }
  return out;
}

export function useReports() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [filters, setFilters] = useState<ReportFilters>(DEFAULT_FILTERS);
  const [years, setYears] = useState<{ id: string; name: string; start: string; end: string; active: boolean }[]>([]);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [kpis, setKpis] = useState<ReportKpis>({ totalClasses: 0, avgAttendance: null, approvedPct: null, activeTeachers: 0 });
  const [opts, setOpts] = useState<{ depts: Opt[]; subjects: Opt[]; teachers: Opt[] }>({ depts: [], subjects: [], teachers: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      // शैक्षिक वर्ष
      const y = await supabase.from("academic_years").select("id,name,start_date,end_date,is_active").eq("org_id", orgId).is("archived_at", null).order("name", { ascending: false });
      if (y.error) throw new Error(y.error.message);
      const yl = asRows<{ id: string; name: string; start_date: string; end_date: string; is_active: boolean }>(y.data).map((r) => ({ id: r.id, name: r.name, start: r.start_date, end: r.end_date, active: r.is_active }));
      setYears(yl);
      const yearId = filters.yearId || yl.find((r) => r.active)?.id || yl[0]?.id || "";
      const yr = yl.find((r) => r.id === yearId);
      if (!yr) {
        setRows([]);
        setKpis({ totalClasses: 0, avgAttendance: null, approvedPct: null, activeTeachers: 0 });
        setLoading(false);
        return;
      }

      // कक्षा, विषय, विभाग, class-subject
      const cl = await supabase.from("classes").select("id,name,department_id").eq("org_id", orgId).eq("academic_year_id", yearId).is("archived_at", null);
      if (cl.error) throw new Error(cl.error.message);
      const classes = asRows<{ id: string; name: string; department_id: string }>(cl.data);
      const classIds = classes.map((c) => c.id);
      const cs = classIds.length
        ? await supabase.from("class_subjects").select("id,class_id,subject_id,teacher_user_id,total_lh").in("class_id", classIds).is("archived_at", null)
        : { data: [], error: null };
      if (cs.error) throw new Error(cs.error.message);
      const csAll = asRows<{ id: string; class_id: string; subject_id: string; teacher_user_id: string | null; total_lh: number | string }>(cs.data);
      const subjIds = [...new Set(csAll.map((c) => c.subject_id))];
      const teacherIds = [...new Set(csAll.map((c) => c.teacher_user_id).filter(Boolean) as string[])];
      const deptIds = [...new Set(classes.map((c) => c.department_id))];
      const [sj, dp, pr] = await Promise.all([
        subjIds.length ? supabase.from("subjects").select("id,name,name_en").in("id", subjIds) : Promise.resolve({ data: [], error: null }),
        deptIds.length ? supabase.from("departments").select("id,name,name_en").in("id", deptIds) : Promise.resolve({ data: [], error: null }),
        teacherIds.length ? supabase.from("profiles").select("id,full_name,email").in("id", teacherIds) : Promise.resolve({ data: [], error: null }),
      ]);
      const subjMap = new Map(asRows<{ id: string; name: string; name_en: string | null }>(sj.data).map((x) => [x.id, x]));
      const deptMap = new Map(asRows<{ id: string; name: string; name_en: string | null }>(dp.data).map((x) => [x.id, x]));
      const teacherMap = new Map(asRows<{ id: string; full_name: string; email: string }>(pr.data).map((x) => [x.id, x.full_name || x.email]));
      const clsMap = new Map(classes.map((c) => [c.id, c]));

      // विकल्प (सबै शिक्षक/विषय/विभाग, फिल्टर अगाडि)
      const lbl = (x?: { name: string; name_en: string | null }) => (x ? (x.name_en || x.name) : "—");
      setOpts({
        depts: deptIds.map((id) => ({ id, label: lbl(deptMap.get(id)) })),
        subjects: subjIds.map((id) => ({ id, label: lbl(subjMap.get(id)) })),
        teachers: teacherIds.map((id) => ({ id, label: teacherMap.get(id) ?? "—" })),
      });

      // फिल्टर लागू
      const sel = csAll.filter((c) => {
        const cls = clsMap.get(c.class_id);
        if (filters.deptId && cls?.department_id !== filters.deptId) return false;
        if (filters.subjectId && c.subject_id !== filters.subjectId) return false;
        if (filters.teacherId && c.teacher_user_id !== filters.teacherId) return false;
        return true;
      });
      const selIds = sel.map((c) => c.id);

      // दायरा
      const range = filters.period === "year" ? { from: yr.start, to: yr.end } : bsMonthRange(filters.bsYm);
      const from = range.from < yr.start ? yr.start : range.from;
      const to = range.to > yr.end ? yr.end : range.to;

      const dEntries = selIds.length
        ? await supabase.from("diary_entries").select("class_subject_id,teacher_user_id,lh,total_students,present_count,entry_date").eq("org_id", orgId).in("class_subject_id", selIds).gte("entry_date", from).lte("entry_date", to)
        : { data: [], error: null };
      if (dEntries.error) throw new Error(dEntries.error.message);
      const entries = asRows<{ class_subject_id: string; teacher_user_id: string; lh: number | string; total_students: number; present_count: number }>(dEntries.data);

      const [lp, cu] = await Promise.all([
        selIds.length ? supabase.from("lesson_plans").select("class_subject_id,status").eq("org_id", orgId).in("class_subject_id", selIds) : Promise.resolve({ data: [], error: null }),
        selIds.length ? supabase.from("course_units").select("class_subject_id,status").eq("org_id", orgId).in("class_subject_id", selIds) : Promise.resolve({ data: [], error: null }),
      ]);
      const plans = [...asRows<{ class_subject_id: string; status: string }>(lp.data), ...asRows<{ class_subject_id: string; status: string }>(cu.data)];

      // पङ्क्ति बनाउने (class-subject प्रति)
      const built: ReportRow[] = sel.map((c) => {
        const cls = clsMap.get(c.class_id);
        const mine = entries.filter((e) => e.class_subject_id === c.id);
        const lhDone = mine.reduce((s, e) => s + Number(e.lh), 0);
        const myPlans = plans.filter((p) => p.class_subject_id === c.id);
        const approved = myPlans.filter((p) => p.status === "approved").length;
        const planned = Number(c.total_lh);
        return {
          key: c.id,
          teacherId: c.teacher_user_id ?? "",
          teacherName: c.teacher_user_id ? (teacherMap.get(c.teacher_user_id) ?? "—") : "—",
          deptName: lbl(deptMap.get(cls?.department_id ?? "")),
          subjectName: lbl(subjMap.get(c.subject_id)),
          className: cls?.name ?? "—",
          lhPlanned: planned,
          lhDone,
          attendancePct: weightedAttendance(mine.map((e) => ({ totalStudents: e.total_students, presentCount: e.present_count }))),
          plansTotal: myPlans.length,
          plansApproved: approved,
          approvedPct: pct(approved, myPlans.length),
          progress: progressPct(lhDone, planned),
        };
      });
      built.sort((a, b) => a.teacherName.localeCompare(b.teacherName) || a.className.localeCompare(b.className));
      setRows(built);

      // KPI
      const allPlans = built.reduce((s, r) => s + r.plansTotal, 0);
      const allApproved = built.reduce((s, r) => s + r.plansApproved, 0);
      setKpis({
        totalClasses: entries.length,
        avgAttendance: weightedAttendance(entries.map((e) => ({ totalStudents: e.total_students, presentCount: e.present_count }))),
        approvedPct: pct(allApproved, allPlans),
        activeTeachers: new Set(entries.map((e) => e.teacher_user_id)).size,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [orgId, filters]);

  useEffect(() => {
    void load();
  }, [load]);

  const periodLabel = useMemo(() => {
    const yr = years.find((y) => y.id === (filters.yearId || years.find((r) => r.active)?.id));
    return { year: yr?.name ?? "", bsYm: filters.bsYm, period: filters.period };
  }, [years, filters]);

  return { filters, setFilters, years, rows, kpis, opts, loading, error, reload: load, periodLabel };
}
