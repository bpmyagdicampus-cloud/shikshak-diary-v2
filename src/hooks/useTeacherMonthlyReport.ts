import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { adIsoToBs, bsToAdIso, toNepaliDigits } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { listBsMonths } from "./useReports";

export const BS_MONTH_NAMES_EN = [
  "", "Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Paush", "Magh", "Falgun", "Chaitra",
];

export const BS_MONTH_NAMES_NE = [
  "",
  "\u092c\u0948\u0936\u093e\u0916",
  "\u091c\u0947\u0920",
  "\u0905\u0938\u093e\u0930",
  "\u0938\u093e\u0909\u0928",
  "\u092d\u0926\u094c",
  "\u0905\u0938\u094b\u091c",
  "\u0915\u093e\u0930\u094d\u0924\u093f\u0915",
  "\u092e\u0902\u0938\u093f\u0930",
  "\u092a\u094c\u0937",
  "\u092e\u093e\u0918",
  "\u092b\u093e\u0917\u0941\u0928",
  "\u091a\u0948\u0924",
];

const WEEKDAYS_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_SHORT_NE = [
  "\u0906\u0907\u0924",
  "\u0938\u094b\u092e",
  "\u092e\u0919\u094d\u0917\u0932",
  "\u092c\u0941\u0927",
  "\u092c\u093f\u0939\u093f",
  "\u0936\u0941\u0915\u094d\u0930",
  "\u0936\u0928\u093f",
];
const WEEKDAYS_FULL_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAYS_FULL_NE = [
  "\u0906\u0907\u0924\u092c\u093e\u0930",
  "\u0938\u094b\u092e\u092c\u093e\u0930",
  "\u092e\u0919\u094d\u0917\u0932\u092c\u093e\u0930",
  "\u092c\u0941\u0927\u092c\u093e\u0930",
  "\u092c\u093f\u0939\u093f\u092c\u093e\u0930",
  "\u0936\u0941\u0915\u094d\u0930\u092c\u093e\u0930",
  "\u0936\u0928\u093f\u092c\u093e\u0930",
];

export function currentBsYearMonth(): string {
  const parts = adIsoToBs(todayIso()).split("-");
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  if (!y || !m) return "";
  return `${y}-${String(m).padStart(2, "0")}`;
}

export function formatBsYmLabel(bsYm: string, lang: "ne" | "en"): string {
  const [yStr, mStr] = bsYm.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return bsYm;
  if (lang === "ne") {
    return `${toNepaliDigits(y)} ${BS_MONTH_NAMES_NE[m] ?? toNepaliDigits(m)}`;
  }
  return `${y} ${BS_MONTH_NAMES_EN[m] ?? m}`;
}

export interface MonthlySubjectCol {
  csId: string;
  code: string;
  classLabel: string;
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
  dateLabelNe: string;
  dayName: string;
  dayNameNe: string;
  isWeekend: boolean;
  isHoliday: boolean;
  cells: Record<string, MonthlyDayCell>;
  remarks: string;
  remarksNe: string;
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
  campusNameNe: string;
  campusAddress: string;
  campusAddressNe: string;
  campusPhone: string;
  campusEmail: string;
  campusWebsite: string;
  campusLogo: string;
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

function compactSubjectCode(code: string | null | undefined, name: string): string {
  const cleanCode = (code ?? "").trim();
  if (cleanCode) return cleanCode;
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 8);
  return words.map((w) => w[0]).join("").toUpperCase().slice(0, 6);
}

function normalizeActivityToken(token: string): string {
  const raw = token.trim();
  const low = raw.toLowerCase();
  const rest = raw.includes(":") ? raw.split(":").slice(1).join(":").trim() : "";
  if (low === "student absent" || low.startsWith("student absent:")) return rest ? `SA (${rest})` : "SA";
  if (low === "teacher absent" || low.startsWith("teacher absent:")) return rest ? `TA (${rest})` : "TA";
  if (low === "program" || low.startsWith("program:")) return rest ? `program (${rest})` : "program";
  if (low === "exam" || low.startsWith("exam:")) return rest ? `exam (${rest})` : "exam";
  return raw;
}

function daysInBsMonth(bsYear: number, bsMonth: number): { day: number; adIso: string; dow: number }[] {
  const out: { day: number; adIso: string; dow: number }[] = [];
  for (let d = 1; d <= 32; d++) {
    try {
      const ad = bsToAdIso(bsYear, bsMonth, d);
      if (!ad) break;
      const dt = new Date(`${ad}T00:00:00`);
      if (Number.isNaN(dt.getTime())) break;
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
      const [orgRes, yrsRes, memRes, calSetRes] = await Promise.all([
        supabase.from("organizations").select("name,name_en,address,address_en,phone,email,website,logo_url,head_name").eq("id", orgId).maybeSingle(),
        supabase.from("academic_years").select("id,name,start_date,end_date,is_active").eq("org_id", orgId).is("archived_at", null).order("name", { ascending: false }),
        supabase.from("memberships").select("user_id,role,department_id").eq("org_id", orgId).eq("is_active", true),
        supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle(),
      ]);
      if (orgRes.error) throw orgRes.error;
      if (yrsRes.error) throw yrsRes.error;

      const rawOff = (calSetRes.data as { weekly_off_days?: number[] | null } | null)?.weekly_off_days;
      const weeklyOffDays = Array.isArray(rawOff) && rawOff.length ? rawOff : [6];

      const yrs = asRows<{ id: string; name: string; start_date: string; end_date: string; is_active: boolean }>(yrsRes.data);
      const activeYear = yrs.find((y) => y.is_active) ?? yrs[0] ?? null;
      const curYm = currentBsYearMonth();
      const rawMonths = activeYear ? listBsMonths(activeYear.start_date, activeYear.end_date) : [];
      const monthOpts = curYm && !rawMonths.includes(curYm) ? [...rawMonths, curYm].sort() : rawMonths;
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
      const bsYm = selectedBsYm || (curYm && monthOpts.includes(curYm) ? curYm : monthOpts[monthOpts.length - 1] || curYm);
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

      const csRes = await supabase
        .from("class_subjects")
        .select("id,class_id,subject_id,total_lh,classes(name),subjects(code,name,name_en)")
        .eq("org_id", orgId)
        .eq("teacher_user_id", targetTeacher)
        .is("archived_at", null);
      if (csRes.error) throw csRes.error;

      type RawCs = {
        id: string;
        total_lh: number | null;
        classes: { name: string } | { name: string }[] | null;
        subjects: { code: string | null; name: string; name_en: string | null } | { code: string | null; name: string; name_en: string | null }[] | null;
      };
      const csRows = asRows<RawCs>(csRes.data);
      const csIds = csRows.map((c) => c.id);

      const [diaryRes, actRes, catRes, obsRes, leaveRes, holRes] = await Promise.all([
        csIds.length
          ? supabase
              .from("diary_entries")
              .select("class_subject_id,entry_date,lh,present_count,activities,remarks,special_remark,special_in_monthly")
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
        supabase
          .from("calendar_events")
          .select("title,title_en,start_date,end_date,teaching_off,event_type")
          .eq("org_id", orgId)
          .lte("start_date", monthEndAd)
          .gte("end_date", monthStartAd),
      ]);

      const holEvents = asRows<{
        title: string | null;
        title_en: string | null;
        start_date: string;
        end_date: string;
        teaching_off?: boolean | null;
        event_type?: string | null;
      }>(holRes.data).filter((e) => e.teaching_off || e.event_type === "holiday");

      const diaryRows = asRows<{
        class_subject_id: string;
        entry_date: string;
        lh: number;
        present_count: number;
        activities: string[] | null;
        remarks: string | null;
        special_remark: string | null;
        special_in_monthly?: boolean;
      }>(diaryRes.data);

      const subjects: MonthlySubjectCol[] = csRows.map((cs) => {
        const clsName = Array.isArray(cs.classes) ? cs.classes[0]?.name ?? "" : cs.classes?.name ?? "";
        const subObj = Array.isArray(cs.subjects) ? cs.subjects[0] : cs.subjects;
        const subLabel = subObj?.name_en || subObj?.name || "Subject";
        const code = compactSubjectCode(subObj?.code, subLabel);
        const forSub = diaryRows.filter((d) => d.class_subject_id === cs.id);
        const prevLh = forSub.filter((d) => d.entry_date < monthStartAd).reduce((a, b) => a + Number(b.lh || 0), 0);
        const thisMonthLh = forSub.filter((d) => d.entry_date >= monthStartAd && d.entry_date <= monthEndAd).reduce((a, b) => a + Number(b.lh || 0), 0);
        const totalDoneLh = Math.round((prevLh + thisMonthLh) * 100) / 100;
        const totalLh = Number(cs.total_lh || 0);
        const remainingLh = Math.max(0, Math.round((totalLh - totalDoneLh) * 100) / 100);
        const pctDone = totalLh > 0 ? Math.min(100, Math.round((totalDoneLh / totalLh) * 100)) : 0;
        return {
          csId: cs.id,
          code,
          classLabel: clsName,
          label: `${code}${clsName ? ` (${clsName})` : ""}`,
          totalLh,
          prevLh: Math.round(prevLh * 100) / 100,
          thisMonthLh: Math.round(thisMonthLh * 100) / 100,
          totalDoneLh,
          remainingLh,
          pctDone,
        };
      });

      const days: MonthlyDayRow[] = bsDays.map((bd) => {
        const cells: Record<string, MonthlyDayCell> = {};
        const dayRemarksEn: string[] = [];
        const dayRemarksNe: string[] = [];
        const dayEntries = diaryRows.filter((d) => d.entry_date === bd.adIso);
        dayEntries.forEach((de) => {
          const actList = (de.activities ?? []).filter(Boolean).map(normalizeActivityToken).join(", ");
          const actStr = Number(de.lh) > 0 ? `${de.lh} ${actList}`.trim() : actList || "—";
          const stuStr = Number(de.present_count) > 0 || Number(de.lh) > 0 ? String(de.present_count ?? 0) : "";
          cells[de.class_subject_id] = {
            noOfStu: stuStr,
            activities: actStr,
          };
          if (de.special_remark?.trim() && de.special_in_monthly !== false) {
            dayRemarksEn.push(de.special_remark.trim());
            dayRemarksNe.push(de.special_remark.trim());
          }
        });

        const matchedHol = holEvents.filter((e) => bd.adIso >= e.start_date && bd.adIso <= e.end_date);
        const isWeeklyOff = weeklyOffDays.includes(bd.dow) || bd.dow === 6;
        const isHoliday = isWeeklyOff || matchedHol.length > 0;

        if (matchedHol.length > 0) {
          matchedHol.forEach((h) => {
            const hEn = (h.title_en || h.title || "Holiday").trim();
            const hNe = (h.title || h.title_en || "\u092c\u093f\u0926\u093e").trim();
            if (hEn) dayRemarksEn.push(hEn);
            if (hNe) dayRemarksNe.push(hNe);
          });
        } else if (isWeeklyOff && !dayRemarksEn.length) {
          dayRemarksEn.push(WEEKDAYS_FULL_EN[bd.dow] ?? "Holiday");
          dayRemarksNe.push(WEEKDAYS_FULL_NE[bd.dow] ?? "\u092c\u093f\u0926\u093e");
        }

        return {
          day: bd.day,
          adIso: bd.adIso,
          dateLabelEn: `${BS_MONTH_NAMES_EN[bsMonth] ?? bsMonth} ${bd.day}`,
          dateLabelNe: `${BS_MONTH_NAMES_NE[bsMonth] ?? toNepaliDigits(bsMonth)} ${toNepaliDigits(bd.day)}`,
          dayName: WEEKDAYS_SHORT_EN[bd.dow] ?? "",
          dayNameNe: WEEKDAYS_SHORT_NE[bd.dow] ?? "",
          isWeekend: isWeeklyOff,
          isHoliday,
          cells,
          remarks: [...new Set(dayRemarksEn)].join("; "),
          remarksNe: [...new Set(dayRemarksNe)].join("; "),
        };
      });

      // Student Dissertation / Thesis / Project Work -> Additional Activities ONLY
      // Teacher Research (research article, mini research, journal, publication, campus research) -> Progress of Research Work
      const catMap = new Map(
        asRows<{ id: string; code: string; name_ne: string; name_en: string }>(catRes.data).map((c) => [c.id, c]),
      );
      const researchNotes: string[] = [];
      const additionalNotes: string[] = [];
      asRows<{ category_id: string; title: string; details: string }>(actRes.data).forEach((a) => {
        const c = catMap.get(a.category_id);
        const catName = c?.name_en || c?.name_ne || "Activity";
        const text = `${catName}: ${a.title}${a.details ? ` — ${a.details}` : ""}`;
        const combined = `${c?.code ?? ""} ${c?.name_en ?? ""} ${c?.name_ne ?? ""} ${a.title} ${a.details ?? ""}`;
        const isStudentProjectOrThesis = /dissertation|thesis|project\s*work|supervis|student\s*project|\u0936\u094b\u0927\u092a\u0924\u094d\u0930|\u0925\u0947\u0938\u093f\u0938|\u0921\u093f\u091c\u0930\u094d\u091f\u0947\u0938\u0928|\u092a\u0930\u093f\u092f\u094b\u091c\u0928\u093e/i.test(combined);
        const isTeacherResearch = /research|mini\s*research|article|journal|paper|publication|\u0905\u0928\u0941\u0938\u0928\u094d\u0927\u093e\u0928|\u091c\u0930\u094d\u0928\u0932|\u092a\u094d\u0930\u0915\u093e\u0936\u0928/i.test(combined);

        if (isStudentProjectOrThesis) {
          additionalNotes.push(text);
        } else if (isTeacherResearch) {
          researchNotes.push(text);
        } else {
          additionalNotes.push(text);
        }
      });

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

      const leaveDaysCount = asRows<{ start_date: string; end_date: string }>(leaveRes.data).reduce(
        (sum, lv) => sum + overlapDays(lv.start_date, lv.end_date, monthStartAd, monthEndAd),
        0,
      );

      const targetDeptId = memRows.find((m) => m.user_id === targetTeacher && m.department_id)?.department_id ?? null;
      const hodId = targetDeptId
        ? memRows.find((m) => m.role === "department_head" && m.department_id === targetDeptId)?.user_id ?? null
        : null;

      const org = orgRes.data as {
        name: string;
        name_en: string | null;
        address: string | null;
        address_en: string | null;
        phone: string | null;
        email: string | null;
        website: string | null;
        logo_url: string | null;
        head_name: string | null;
      } | null;
      const tProf = profMap.get(targetTeacher);

      setData({
        campusName: org?.name_en || org?.name || "",
        campusNameNe: org?.name || org?.name_en || "",
        campusAddress: org?.address_en || org?.address || "",
        campusAddressNe: org?.address || org?.address_en || "",
        campusPhone: org?.phone || "",
        campusEmail: org?.email || "",
        campusWebsite: org?.website || "",
        campusLogo: org?.logo_url || "",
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
