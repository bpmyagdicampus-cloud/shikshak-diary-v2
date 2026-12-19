import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { bsToAdIso } from "../lib/dates";
import { listBsMonths } from "./useReports";

export const BS_MONTH_NAMES_EN = [
  "", "Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
];

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface MonthlySubjectCol {
  csId: string;
  label: string;
  totalLh: number;
  prevLh: number;
  thisMonthLh: number;
  totalDoneLh: number;
  remainingLh: number;
  pctDone: number;
}

export interface MonthlyDayCell {
  noOfStu: string;
  activities: string;
}

export interface MonthlyDayRow {
  day: number;
  adIso: string;
  dateLabelEn: string;
  dayName: string;
  isWeekend: boolean;
  cells: Record<string, MonthlyDayCell>;
  remarks: string;
}

export interface MonthlyObsRow {
  id: string;
  date: string;
  subject: string;
  classLevel: string;
  personName: string;
  scoreLabel: string;
}

export interface TeacherMonthlyData {
  campusName: string;
  campusAddress: string;
  campusChief: string;
  teacherName: string;
  teacherDesignation: string;
  deptHeadName: string;
  yearName: string;
  bsYm: string;
  bsYear: number;
  bsMonth: number;
  subjects: MonthlySubjectCol[];
  days: MonthlyDayRow[];
  leaveDaysCount: number;
  researchNotes: string[];
  additionalNotes: string[];
  obsConducted: MonthlyObsRow[];
  obsOnMe: MonthlyObsRow[];
}

export interface TeacherOption {
  id: string;
  label: string;
}

function daysInBsMonth(bsYear: number, bsMonth: number): { day: number; adIso: string; dow: number }[] {
  const out: { day: number; adIso: string; dow: number }[] = [];
  for (let d = 1; d <= 32; d++) {
    try {
      const ad = bsToAdIso(bsYear, bsMonth, d);
      if (!ad) break;
      const dt = new Date(`${ad}T00:00:00`);
      if (Number.isNaN(dt.getTime())) break;
      // Avoid spillover into the next month by ensuring AD advances by exactly 1 day
      if (out.length > 0) {
        const prev = new Date(`${out[out.length - 1].adIso}T00:00:00`);
        const diff = Math.round((dt.getTime() - prev.getTime()) / 86_400_000);
        if (diff !== 1) break;
      }
      out.push({ day: d, adIso: ad, dow: dt.getDay() });
    } catch {
      break;
    }
  }
  return out;
}

function gradeFromPct(p: number): string {
  if (p >= 90) return "A+";
  if (p >= 80) return "A";
  if (p >= 70) return "B";
  if (p >= 60) return "C";
  return "D";
}

function overlapDays(startA: string, endA: string, startB: string, endB: string): number {
  const s = startA > startB ? startA : startB;
  const e = endA < endB ? endA : endB;
  if (e < s) return 0;
  const d1 = new Date(`${s}T00:00:00`).getTime();
  const d2 = new Date(`${e}T00:00:00`).getTime();
  return Math.floor((d2 - d1) / 86_400_000) + 1;
}

export function useTeacherMonthlyReport(selectedTeacherId: string, selectedBsYm: string) {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const myUserId = useAuthStore((s) => s.session?.user.id ?? "");

  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [months, setMonths] = useState<string[]>([]);
  const [data, setData] = useState<TeacherMonthlyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // 1. Academic years & month list + org + teachers list
      const [orgRes, yrsRes, memRes] = await Promise.all([
        supabase.from("organizations").select("name,name_en,address,head_name").eq("id", orgId).maybeSingle(),
        supabase.from("academic_years").select("id,name,start_date,end_date,is_active").eq("org_id", orgId).is("archived_at", null).order("name", { ascending: false }),
        supabase.from("memberships").select("user_id,role,department_id").eq("org_id", orgId).eq("is_active", true),
      ]);
      if (orgRes.error) throw orgRes.error;
      if (yrsRes.error) throw yrsRes.error;

      const yrs = asRows<{ id: string; name: string; start_date: string; end_date: string; is_active: boolean }>(yrsRes.data);
      const activeYear = yrs.find((y) => y.is_active) ?? yrs[0] ?? null;
      const monthOpts = activeYear ? listBsMonths(activeYear.start_date, activeYear.end_date) : [];
      setMonths(monthOpts);

      const memRows = asRows<{ user_id: string; role: string; department_id: string | null }>(memRes.data);
      const staffIds = [...new Set(memRows.filter((m) => m.role === "teacher" || m.role === "department_head").map((m) => m.user_id))];
      const profRes = staffIds.length
        ? await supabase.from("profiles").select("id,full_name,email,designation").in("id", staffIds)
        : { data: [], error: null };
      const profRows = asRows<{ id: string; full_name: string; email: string | null; designation: string | null }>(profRes.data);
      const profMap = new Map(profRows.map((p) => [p.id, p]));

      setTeachers(staffIds.map((id) => {
        const p = profMap.get(id);
        return { id, label: p?.full_name || p?.email || id };
      }));

      const targetTeacher = selectedTeacherId || (staffIds.includes(myUserId) ? myUserId : staffIds[0] || myUserId);
      const bsYm = selectedBsYm || monthOpts[monthOpts.length - 1] || "";
      if (!targetTeacher || !bsYm) {
        setData(null);
        setLoading(false);
        return;
      }

      const [bsYStr, bsMStr] = bsYm.split("-");
      const bsYear = Number(bsYStr);
      const bsMonth = Number(bsMStr);
      const bsDays = daysInBsMonth(bsYear, bsMonth);
      const monthStartAd = bsDays[0]?.adIso ?? activeYear?.start_date ?? "";
      const monthEndAd = bsDays[bsDays.length - 1]?.adIso ?? activeYear?.end_date ?? "";
      const yearStartAd = activeYear?.start_date ?? monthStartAd;

      // 2. Teacher's class subjects
      const csRes = await supabase
        .from("class_subjects")
        .select("id,class_id,subject_id,total_lh,classes(name),subjects(name,name_en)")
        .eq("org_id", orgId)
        .eq("teacher_user_id", targetTeacher)
        .is("archived_at", null);
      if (csRes.error) throw csRes.error;

      type RawCs = {
        id: string;
        total_lh: number | null;
        classes: { name: string } | { name: string }[] | null;
        subjects: { name: string; name_en: string | null } | { name: string; name_en: string | null }[] | null;
      };
      const csRows = asRows<RawCs>(csRes.data);
      const csIds = csRows.map((c) => c.id);

      // 3. Parallel fetch: diary entries (year start → month end), teaching activities, peer observations, leave requests
      const [diaryRes, actRes, catRes, obsRes, leaveRes] = await Promise.all([
        csIds.length
          ? supabase
              .from("diary_entries")
              .select("class_subject_id,entry_date,lh,present_count,activities,remarks,special_remark")
              .eq("org_id", orgId)
              .eq("teacher_user_id", targetTeacher)
              .in("class_subject_id", csIds)
              .gte("entry_date", yearStartAd)
              .lte("entry_date", monthEndAd)
          : Promise.resolve({ data: [], error: null }),
        supabase
          .from("teaching_activities")
          .select("category_id,activity_date,title,details,quantity")
          .eq("teacher_user_id", targetTeacher)
          .gte("activity_date", monthStartAd)
          .lte("activity_date", monthEndAd),
        supabase
          .from("activity_categories")
          .select("id,code,name_ne,name_en")
          .eq("org_id", orgId),
        supabase
          .from("peer_observations")
          .select("id,observer_user_id,observed_user_id,observation_date,subject,class_level,total")
          .or(`observer_user_id.eq.${targetTeacher},observed_user_id.eq.${targetTeacher}`)
          .gte("observation_date", monthStartAd)
          .lte("observation_date", monthEndAd),
        supabase
          .from("leave_requests")
          .select("start_date,end_date,status")
          .eq("org_id", orgId)
          .eq("user_id", targetTeacher)
          .eq("status", "approved")
          .lte("start_date", monthEndAd)
          .gte("end_date", monthStartAd),
      ]);

      // Build subject progress columns
      const diaryRows = asRows<{
        class_subject_id: string;
        entry_date: string;
        lh: number;
        present_count: number;
        activities: string[] | null;
        remarks: string | null;
        special_remark: string | null;
      }>(diaryRes.data);

      const subjects: MonthlySubjectCol[] = csRows.map((cs) => {
        const clsName = Array.isArray(cs.classes) ? cs.classes[0]?.name ?? "" : cs.classes?.name ?? "";
        const subObj = Array.isArray(cs.subjects) ? cs.subjects[0] : cs.subjects;
        const subLabel = subObj?.name_en || subObj?.name || "Subject";
        const forSub = diaryRows.filter((d) => d.class_subject_id === cs.id);
        const prevLh = forSub.filter((d) => d.entry_date < monthStartAd).reduce((a, b) => a + Number(b.lh || 0), 0);
        const thisMonthLh = forSub.filter((d) => d.entry_date >= monthStartAd && d.entry_date <= monthEndAd).reduce((a, b) => a + Number(b.lh || 0), 0);
        const totalDoneLh = Math.round((prevLh + thisMonthLh) * 100) / 100;
        const totalLh = Number(cs.total_lh || 0);
        const remainingLh = Math.max(0, Math.round((totalLh - totalDoneLh) * 100) / 100);
        const pctDone = totalLh > 0 ? Math.min(100, Math.round((totalDoneLh / totalLh) * 100)) : 0;
        return {
          csId: cs.id,
          label: `${subLabel}${clsName ? ` (${clsName})` : ""}`,
          totalLh,
          prevLh: Math.round(prevLh * 100) / 100,
          thisMonthLh: Math.round(thisMonthLh * 100) / 100,
          totalDoneLh,
          remainingLh,
          pctDone,
        };
      });

      // Build daily matrix rows
      const days: MonthlyDayRow[] = bsDays.map((bd) => {
        const cells: Record<string, MonthlyDayCell> = {};
        const dayRemarks: string[] = [];
        const dayEntries = diaryRows.filter((d) => d.entry_date === bd.adIso);
        dayEntries.forEach((de) => {
          const actList = (de.activities ?? []).filter(Boolean).join(", ");
          const actStr = de.lh > 0 ? `${de.lh} ${actList}`.trim() : actList || "—";
          cells[de.class_subject_id] = {
            noOfStu: String(de.present_count ?? 0),
            activities: actStr,
          };
          if (de.special_remark?.trim()) dayRemarks.push(de.special_remark.trim());
          else if (de.remarks?.trim()) dayRemarks.push(de.remarks.trim());
        });
        const isWeekend = bd.dow === 6; // Saturday in Nepal
        if (!dayRemarks.length && bd.dow === 6) dayRemarks.push("Saturday");
        return {
          day: bd.day,
          adIso: bd.adIso,
          dateLabelEn: `${BS_MONTH_NAMES_EN[bsMonth] ?? bsMonth} ${bd.day}`,
          dayName: WEEKDAYS_SHORT[bd.dow] ?? "",
          isWeekend,
          cells,
          remarks: [...new Set(dayRemarks)].join("; "),
        };
      });

      // Research vs Additional activities
      const catMap = new Map(
        asRows<{ id: string; code: string; name_ne: string; name_en: string }>(catRes.data).map((c) => [c.id, c]),
      );
      const researchNotes: string[] = [];
      const additionalNotes: string[] = [];
      asRows<{ category_id: string; title: string; details: string }>(actRes.data).forEach((a) => {
        const c = catMap.get(a.category_id);
        const catName = c?.name_en || c?.name_ne || "Activity";
        const text = `${catName}: ${a.title}${a.details ? ` — ${a.details}` : ""}`;
        if (/research|journal|paper|publication|thesis/i.test(`${c?.code ?? ""} ${c?.name_en ?? ""} ${a.title}`)) {
          researchNotes.push(text);
        } else {
          additionalNotes.push(text);
        }
      });

      // Peer observations (resolve names safely)
      const obsRows = asRows<{
        id: string; observer_user_id: string; observed_user_id: string;
        observation_date: string; subject: string; class_level: string; total: number;
      }>(obsRes.data);
      const otherIds = [...new Set(obsRows.flatMap((o) => [o.observer_user_id, o.observed_user_id]))];
      const missingIds = otherIds.filter((id) => !profMap.has(id));
      if (missingIds.length) {
        const extraP = await supabase.from("profiles").select("id,full_name,email").in("id", missingIds);
        asRows<{ id: string; full_name: string; email: string | null }>(extraP.data).forEach((p) => {
          profMap.set(p.id, { ...p, designation: null });
        });
      }

      const toObsRow = (o: (typeof obsRows)[number], otherId: string): MonthlyObsRow => {
        const pct = Math.round(((o.total ?? 0) / 50) * 100);
        return {
          id: o.id,
          date: o.observation_date,
          subject: o.subject || "—",
          classLevel: o.class_level || "—",
          personName: profMap.get(otherId)?.full_name || profMap.get(otherId)?.email || "—",
          scoreLabel: o.total ? `${pct}% · ${gradeFromPct(pct)}` : "—",
        };
      };

      const obsConducted = obsRows.filter((o) => o.observer_user_id === targetTeacher).map((o) => toObsRow(o, o.observed_user_id));
      const obsOnMe = obsRows.filter((o) => o.observed_user_id === targetTeacher).map((o) => toObsRow(o, o.observer_user_id));

      // Leave days overlapping selected month
      const leaveDaysCount = asRows<{ start_date: string; end_date: string }>(leaveRes.data).reduce(
        (sum, lv) => sum + overlapDays(lv.start_date, lv.end_date, monthStartAd, monthEndAd),
        0,
      );

      // Department Head name for "Checked by"
      const targetDeptId = memRows.find((m) => m.user_id === targetTeacher && m.department_id)?.department_id ?? null;
      const hodId = targetDeptId
        ? memRows.find((m) => m.role === "department_head" && m.department_id === targetDeptId)?.user_id ?? null
        : null;

      const org = orgRes.data as { name: string; name_en: string | null; address: string | null; head_name: string | null } | null;
      const tProf = profMap.get(targetTeacher);

      setData({
        campusName: org?.name_en || org?.name || "",
        campusAddress: org?.address || "",
        campusChief: org?.head_name || "",
        teacherName: tProf?.full_name || tProf?.email || "",
        teacherDesignation: tProf?.designation || "",
        deptHeadName: hodId ? profMap.get(hodId)?.full_name || "" : "",
        yearName: activeYear?.name || "",
        bsYm,
        bsYear,
        bsMonth,
        subjects,
        days,
        leaveDaysCount,
        researchNotes,
        additionalNotes,
        obsConducted,
        obsOnMe,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId, myUserId, selectedTeacherId, selectedBsYm]);

  useEffect(() => {
    void load();
  }, [load]);

  return { teachers, months, data, loading, error, reload: load };
}
