import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { adIsoToBs } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";

export const BS_MONTH_EN = [
  "", "Baisakh", "Jestha", "Asar", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
];

export function formatBsPretty(adIso: string | null | undefined): string {
  if (!adIso) return "";
  try {
    const bs = adIsoToBs(adIso);
    const [y, m, d] = bs.split("-").map(Number);
    if (!y || !m || !d) return bs;
    return `${BS_MONTH_EN[m] ?? m} ${d}, ${y}`;
  } catch {
    return adIso;
  }
}

export type UnitProgressStatus = "completed" | "behind" | "in_progress" | "not_started" | "unmapped";

export interface AnnualUnitProgressRow {
  key: string;
  unitId: string | null;
  unitNo: number | null;
  unitLabel: string;
  startDate: string | null;
  endDate: string | null;
  plannedPeriodLabel: string;
  actualFirstDate: string | null;
  actualLastDate: string | null;
  actualPeriodLabel: string;
  plannedLh: number;
  taughtLh: number;
  varianceLh: number;
  pct: number;
  overdueDays: number;
  status: UnitProgressStatus;
  diaryCount: number;
}

export interface AnnualSubjectProgress {
  csId: string;
  heading: string;
  className: string;
  subjectName: string;
  subjectCode: string;
  plannedTotalLh: number;
  unitPlannedSumLh: number;
  taughtTotalLh: number;
  pct: number;
  completedCount: number;
  behindCount: number;
  inProgressCount: number;
  notStartedCount: number;
  unmappedCount: number;
  rows: AnnualUnitProgressRow[];
}

export interface AnnualProgressSummary {
  totalPlannedLh: number;
  totalTaughtLh: number;
  totalRemainingLh: number;
  varianceLh: number;
  pct: number;
  completedCount: number;
  behindCount: number;
  inProgressCount: number;
  notStartedCount: number;
}

export interface AnnualTeacherOption {
  id: string;
  label: string;
}

export interface AnnualPlanProgressData {
  campusName: string;
  campusNameEn: string;
  campusAddress: string;
  campusChief: string;
  teacherName: string;
  asOfAd: string;
  asOfBsPretty: string;
  yearName: string;
  subjects: AnnualSubjectProgress[];
  summary: AnnualProgressSummary;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim();
}

function extractLeadingUnitNo(text: string): number | null {
  const t = text.trim();
  // Match "Unit 1", "Unit: 1", "UNIT - 2", "U3", "1.", or just "1"
  const m = t.match(/^(?:unit|u)\s*[:\-.]?\s*(\d+)\b/i) ?? t.match(/^(\d+)\s*(?:[:.\-]|$)/);
  if (m) return Number(m[1]);
  return null;
}

function daysBetween(fromIso: string, toIso: string): number {
  const d1 = new Date(`${fromIso}T00:00:00`).getTime();
  const d2 = new Date(`${toIso}T00:00:00`).getTime();
  return Math.round((d2 - d1) / 86_400_000);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function useAnnualPlanProgress(selectedTeacherId: string) {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const myUserId = useAuthStore((s) => s.session?.user.id ?? "");

  const [teachers, setTeachers] = useState<AnnualTeacherOption[]>([]);
  const [data, setData] = useState<AnnualPlanProgressData | null>(null);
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
      const [orgRes, yrsRes, memRes] = await Promise.all([
        supabase.from("organizations").select("name,name_en,address,head_name").eq("id", orgId).maybeSingle(),
        supabase.from("academic_years").select("id,name,start_date,end_date,is_active").eq("org_id", orgId).is("archived_at", null).order("name", { ascending: false }),
        supabase.from("memberships").select("user_id,role").eq("org_id", orgId).eq("is_active", true),
      ]);
      if (orgRes.error) throw orgRes.error;
      if (yrsRes.error) throw yrsRes.error;

      const yrs = asRows<{ id: string; name: string; start_date: string; end_date: string; is_active: boolean }>(yrsRes.data);
      const activeYear = yrs.find((y) => y.is_active) ?? yrs[0] ?? null;

      const memRows = asRows<{ user_id: string; role: string }>(memRes.data);
      const staffIds = [...new Set(memRows.filter((m) => m.role === "teacher" || m.role === "department_head").map((m) => m.user_id))];
      const profRes = staffIds.length
        ? await supabase.from("profiles").select("id,full_name,email").in("id", staffIds)
        : { data: [], error: null };
      const profRows = asRows<{ id: string; full_name: string; email: string | null }>(profRes.data);
      const profMap = new Map(profRows.map((p) => [p.id, p]));

      setTeachers(staffIds.map((id) => {
        const p = profMap.get(id);
        return { id, label: p?.full_name || p?.email || id };
      }));

      const targetTeacher = selectedTeacherId || (staffIds.includes(myUserId) ? myUserId : staffIds[0] || myUserId);
      if (!targetTeacher) {
        setData(null);
        setLoading(false);
        return;
      }

      const csRes = await supabase
        .from("class_subjects")
        .select("id,total_lh,classes(name),subjects(name,name_en,code)")
        .eq("org_id", orgId)
        .eq("teacher_user_id", targetTeacher)
        .is("archived_at", null);
      if (csRes.error) throw csRes.error;

      type RawCs = {
        id: string;
        total_lh: number | null;
        classes: { name: string } | { name: string }[] | null;
        subjects: { name: string; name_en: string | null; code: string | null } | { name: string; name_en: string | null; code: string | null }[] | null;
      };
      const csRows = asRows<RawCs>(csRes.data);
      const csIds = csRows.map((c) => c.id);

      const yearStartAd = activeYear?.start_date ?? "2000-01-01";
      const [unitsRes, diaryRes] = await Promise.all([
        csIds.length
          ? supabase
              .from("course_units")
              .select("id,class_subject_id,unit_no,title,planned_lh,start_date,end_date,status")
              .eq("org_id", orgId)
              .in("class_subject_id", csIds)
              .is("archived_at", null)
              .order("unit_no", { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        csIds.length
          ? supabase
              .from("diary_entries")
              .select("class_subject_id,entry_date,lh,unit,topic")
              .eq("org_id", orgId)
              .eq("teacher_user_id", targetTeacher)
              .in("class_subject_id", csIds)
              .gte("entry_date", yearStartAd)
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (unitsRes.error) throw unitsRes.error;
      if (diaryRes.error) throw diaryRes.error;

      type RawUnit = {
        id: string;
        class_subject_id: string;
        unit_no: number;
        title: string;
        planned_lh: number;
        start_date: string | null;
        end_date: string | null;
        status: string;
      };
      type RawDiary = {
        class_subject_id: string;
        entry_date: string;
        lh: number;
        unit: string;
        topic: string;
      };

      const allUnits = asRows<RawUnit>(unitsRes.data);
      const allDiary = asRows<RawDiary>(diaryRes.data);
      const today = todayIso();

      const subjects: AnnualSubjectProgress[] = [];
      const summary: AnnualProgressSummary = {
        totalPlannedLh: 0,
        totalTaughtLh: 0,
        totalRemainingLh: 0,
        varianceLh: 0,
        pct: 0,
        completedCount: 0,
        behindCount: 0,
        inProgressCount: 0,
        notStartedCount: 0,
      };

      for (const cs of csRows) {
        const clsObj = Array.isArray(cs.classes) ? cs.classes[0] : cs.classes;
        const subObj = Array.isArray(cs.subjects) ? cs.subjects[0] : cs.subjects;
        const className = clsObj?.name ?? "";
        const subjectName = subObj?.name_en || subObj?.name || "";
        const subjectCode = subObj?.code ?? "";
        const units = allUnits.filter((u) => u.class_subject_id === cs.id);
        const diaries = allDiary.filter((d) => d.class_subject_id === cs.id);

        // Map diary entries to matching unit IDs
        const matchedByUnit = new Map<string, RawDiary[]>();
        const unmapped: RawDiary[] = [];
        for (const u of units) matchedByUnit.set(u.id, []);

        for (const d of diaries) {
          const dNorm = norm(d.unit || "");
          const dNo = extractLeadingUnitNo(d.unit || "");
          let matched: RawUnit | undefined;

          if (dNorm) {
            matched = units.find((u) => norm(u.title) === dNorm || norm(`Unit ${u.unit_no}: ${u.title}`) === dNorm || norm(`Unit ${u.unit_no} ${u.title}`) === dNorm);
            if (!matched && dNo !== null) {
              matched = units.find((u) => u.unit_no === dNo);
            }
            if (!matched) {
              matched = units.find((u) => {
                const ut = norm(u.title);
                return ut.length >= 4 && (dNorm.includes(ut) || ut.includes(dNorm));
              });
            }
          }

          if (matched) {
            matchedByUnit.get(matched.id)!.push(d);
          } else if (Number(d.lh) > 0) {
            unmapped.push(d);
          }
        }

        const rows: AnnualUnitProgressRow[] = [];
        let completedCount = 0;
        let behindCount = 0;
        let inProgressCount = 0;
        let notStartedCount = 0;
        let unmappedCount = 0;
        let unitPlannedSumLh = 0;
        let taughtTotalLh = 0;

        for (const u of units) {
          const uDiaries = matchedByUnit.get(u.id) ?? [];
          const plannedLh = round1(Number(u.planned_lh) || 0);
          const taughtLh = round1(uDiaries.reduce((sum, x) => sum + (Number(x.lh) || 0), 0));
          const varianceLh = round1(taughtLh - plannedLh);
          const pct = plannedLh > 0 ? Math.min(100, Math.round((taughtLh / plannedLh) * 100)) : (taughtLh > 0 ? 100 : 0);

          const dates = uDiaries.map((x) => x.entry_date).filter(Boolean).sort();
          const actualFirstDate = dates[0] ?? null;
          const actualLastDate = dates[dates.length - 1] ?? null;
          const plannedPeriodLabel = u.start_date && u.end_date
            ? `${formatBsPretty(u.start_date)} – ${formatBsPretty(u.end_date)}`
            : u.start_date
              ? formatBsPretty(u.start_date)
              : "—";
          const actualPeriodLabel = actualFirstDate && actualLastDate
            ? actualFirstDate === actualLastDate
              ? formatBsPretty(actualFirstDate)
              : `${formatBsPretty(actualFirstDate)} – ${formatBsPretty(actualLastDate)}`
            : "—";

          let overdueDays = 0;
          let status: UnitProgressStatus = "not_started";
          if (plannedLh > 0 && taughtLh >= plannedLh) {
            status = "completed";
            completedCount++;
          } else if (u.end_date && today > u.end_date && taughtLh < plannedLh) {
            status = "behind";
            overdueDays = Math.max(1, daysBetween(u.end_date, today));
            behindCount++;
          } else if (u.start_date && u.end_date && today >= u.start_date && today <= u.end_date && plannedLh > 0) {
            const totalDays = Math.max(1, daysBetween(u.start_date, u.end_date) + 1);
            const elapsed = Math.max(1, daysBetween(u.start_date, today) + 1);
            const expectedRatio = elapsed / totalDays;
            const actualRatio = taughtLh / plannedLh;
            if (actualRatio + 0.15 < expectedRatio) {
              status = "behind";
              behindCount++;
            } else if (taughtLh > 0) {
              status = "in_progress";
              inProgressCount++;
            } else {
              status = "not_started";
              notStartedCount++;
            }
          } else if (taughtLh > 0) {
            status = "in_progress";
            inProgressCount++;
          } else {
            status = "not_started";
            notStartedCount++;
          }

          unitPlannedSumLh += plannedLh;
          taughtTotalLh += taughtLh;

          const trimmedTitle = (u.title || "").trim();
          const hasUnitPrefix = /^(?:unit|u)\s*[:\-.]?\s*\d+/i.test(trimmedTitle);
          const unitLabel = trimmedTitle
            ? (hasUnitPrefix ? trimmedTitle : `Unit ${u.unit_no}: ${trimmedTitle}`)
            : `Unit ${u.unit_no}`;

          rows.push({
            key: u.id,
            unitId: u.id,
            unitNo: u.unit_no,
            unitLabel,
            startDate: u.start_date,
            endDate: u.end_date,
            plannedPeriodLabel,
            actualFirstDate,
            actualLastDate,
            actualPeriodLabel,
            plannedLh,
            taughtLh,
            varianceLh,
            pct,
            overdueDays,
            status,
            diaryCount: uDiaries.length,
          });
        }

        if (unmapped.length > 0) {
          const uTaught = round1(unmapped.reduce((sum, x) => sum + (Number(x.lh) || 0), 0));
          const uDates = unmapped.map((x) => x.entry_date).filter(Boolean).sort();
          const first = uDates[0] ?? null;
          const last = uDates[uDates.length - 1] ?? null;
          taughtTotalLh += uTaught;
          unmappedCount = 1;
          rows.push({
            key: `${cs.id}-unmapped`,
            unitId: null,
            unitNo: null,
            unitLabel: `Other / Unmapped diary entries (${unmapped.length})`,
            startDate: null,
            endDate: null,
            plannedPeriodLabel: "—",
            actualFirstDate: first,
            actualLastDate: last,
            actualPeriodLabel: first && last ? (first === last ? formatBsPretty(first) : `${formatBsPretty(first)} – ${formatBsPretty(last)}`) : "—",
            plannedLh: 0,
            taughtLh: uTaught,
            varianceLh: uTaught,
            pct: 100,
            overdueDays: 0,
            status: "unmapped",
            diaryCount: unmapped.length,
          });
        }

        const plannedTotalLh = round1(Number(cs.total_lh) > 0 ? Number(cs.total_lh) : unitPlannedSumLh);
        const pct = plannedTotalLh > 0 ? Math.min(100, Math.round((taughtTotalLh / plannedTotalLh) * 100)) : 0;
        const subjectTitle = [subjectName, subjectCode].filter(Boolean).join(" ");
        const heading = [className, subjectTitle].filter(Boolean).join(" · ");

        subjects.push({
          csId: cs.id,
          heading,
          className,
          subjectName,
          subjectCode,
          plannedTotalLh,
          unitPlannedSumLh: round1(unitPlannedSumLh),
          taughtTotalLh: round1(taughtTotalLh),
          pct,
          completedCount,
          behindCount,
          inProgressCount,
          notStartedCount,
          unmappedCount,
          rows,
        });

        summary.totalPlannedLh = round1(summary.totalPlannedLh + plannedTotalLh);
        summary.totalTaughtLh = round1(summary.totalTaughtLh + taughtTotalLh);
        summary.completedCount += completedCount;
        summary.behindCount += behindCount;
        summary.inProgressCount += inProgressCount;
        summary.notStartedCount += notStartedCount;
      }

      summary.totalRemainingLh = round1(Math.max(0, summary.totalPlannedLh - summary.totalTaughtLh));
      summary.varianceLh = round1(summary.totalTaughtLh - summary.totalPlannedLh);
      summary.pct = summary.totalPlannedLh > 0 ? Math.min(100, Math.round((summary.totalTaughtLh / summary.totalPlannedLh) * 100)) : 0;

      const orgObj = orgRes.data as { name?: string; name_en?: string | null; address?: string | null; head_name?: string | null } | null;
      const teacherProf = profMap.get(targetTeacher);

      setData({
        campusName: orgObj?.name ?? "",
        campusNameEn: orgObj?.name_en || orgObj?.name || "",
        campusAddress: orgObj?.address ?? "",
        campusChief: orgObj?.head_name ?? "",
        teacherName: teacherProf?.full_name || teacherProf?.email || "",
        asOfAd: today,
        asOfBsPretty: formatBsPretty(today),
        yearName: activeYear?.name ?? "",
        subjects,
        summary,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [orgId, myUserId, selectedTeacherId]);

  useEffect(() => {
    void load();
  }, [load]);

  return { teachers, data, loading, error, reload: load };
}
