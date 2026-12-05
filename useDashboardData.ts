import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { classifyDay, todayIso, type CalEvent, type DayKind } from "../lib/calendarDays";

/** गृहपृष्ठका डाटा: आजको स्थिति, KPI, हालैका डायरी, र आगामी योजना */

export interface RecentDiaryItem { id: string; date: string; className: string; subjectName: string; lh: number; topic: string }
export interface UpcomingPlanItem { id: string; date: string; title: string; lh: number; status: "draft" | "submitted" | "approved" }

export interface DashboardData {
  loading: boolean;
  error: string | null;
  todayKind: DayKind;
  todayTitles: string[];
  monthDiaryCount: number;
  pendingApprovals: number;
  activeStudents: number;
  recentDiary: RecentDiaryItem[];
  upcomingPlans: UpcomingPlanItem[];
  reload: () => Promise<void>;
}

const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;

export function useDashboardData(isStaff: boolean): DashboardData {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [state, setState] = useState<Omit<DashboardData, "reload">>({
    loading: false, error: null, todayKind: "class", todayTitles: [],
    monthDiaryCount: 0, pendingApprovals: 0, activeStudents: 0, recentDiary: [], upcomingPlans: [],
  });

  const load = useCallback(async () => {
    if (!orgId || !userId) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const today = todayIso();

      // आजको स्थिति (सक्रिय कार्यक्रम + साप्ताहिक बिदा)
      const [ev, set] = await Promise.all([
        supabase.from("calendar_events").select("id,title,event_type,teaching_off,campus_open,start_date,end_date,is_active").eq("org_id", orgId).eq("is_active", true),
        supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle(),
      ]);
      if (ev.error) throw new Error(ev.error.message);
      const events: CalEvent[] = asRows<{ id: string; title: string; event_type: string; teaching_off: boolean; campus_open: boolean; start_date: string; end_date: string | null }>(ev.data).map((e) => ({
        id: e.id, title: e.title, eventType: e.event_type, startDate: e.start_date, endDate: e.end_date, teachingOff: e.teaching_off, campusOpen: e.campus_open,
      }));
      const weekly = (set.data as { weekly_off_days: number[] } | null)?.weekly_off_days ?? [6];
      const info = classifyDay(today, weekly, events);

      // शिक्षकको कक्षा-विषय नाम
      const cs = await supabase.from("class_subjects").select("id,class_id,subject_id").eq("org_id", orgId).eq("teacher_user_id", userId).is("archived_at", null);
      if (cs.error) throw new Error(cs.error.message);
      const csRows = asRows<{ id: string; class_id: string; subject_id: string }>(cs.data);
      const classIds = [...new Set(csRows.map((r) => r.class_id))];
      const subjIds = [...new Set(csRows.map((r) => r.subject_id))];
      const [cl, sj] = await Promise.all([
        classIds.length ? supabase.from("classes").select("id,name").in("id", classIds) : Promise.resolve({ data: [], error: null }),
        subjIds.length ? supabase.from("subjects").select("id,name").in("id", subjIds) : Promise.resolve({ data: [], error: null }),
      ]);
      const cMap = new Map(asRows<{ id: string; name: string }>(cl.data).map((c) => [c.id, c.name]));
      const sMap = new Map(asRows<{ id: string; name: string }>(sj.data).map((s) => [s.id, s.name]));
      const csMap = new Map(csRows.map((r) => [r.id, { cls: cMap.get(r.class_id) ?? "—", sub: sMap.get(r.subject_id) ?? "—" }]));

      // हालैका डायरी (५ वटा) र यो महिनाको संख्या
      const [dr, dc] = await Promise.all([
        supabase.from("diary_entries").select("id,entry_date,lh,topic,class_subject_id").eq("teacher_user_id", userId).eq("org_id", orgId).order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(5),
        supabase.from("diary_entries").select("id", { count: "exact", head: true }).eq("teacher_user_id", userId).eq("org_id", orgId).gte("entry_date", monthStart(today)),
      ]);
      if (dr.error) throw new Error(dr.error.message);
      const recentDiary: RecentDiaryItem[] = asRows<{ id: string; entry_date: string; lh: number | string; topic: string; class_subject_id: string }>(dr.data).map((r) => ({
        id: r.id, date: r.entry_date, lh: Number(r.lh), topic: r.topic,
        className: csMap.get(r.class_subject_id)?.cls ?? "—", subjectName: csMap.get(r.class_subject_id)?.sub ?? "—",
      }));

      // आगामी पाठ योजना (५ वटा)
      const pr = await supabase.from("lesson_plans").select("id,plan_date,title,lh,status").eq("teacher_user_id", userId).eq("org_id", orgId).gte("plan_date", today).order("plan_date").limit(5);
      if (pr.error) throw new Error(pr.error.message);
      const upcomingPlans: UpcomingPlanItem[] = asRows<{ id: string; plan_date: string; title: string; lh: number | string; status: UpcomingPlanItem["status"] }>(pr.data).map((p) => ({
        id: p.id, date: p.plan_date, title: p.title, lh: Number(p.lh), status: p.status,
      }));

      // स्टाफको लागि: स्वीकृति बाँकी र सक्रिय विद्यार्थी
      let pendingApprovals = 0;
      let activeStudents = 0;
      if (isStaff) {
        const [u, l, s] = await Promise.all([
          supabase.from("course_units").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "submitted"),
          supabase.from("lesson_plans").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "submitted"),
          supabase.from("students").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("is_active", true),
        ]);
        pendingApprovals = (u.count ?? 0) + (l.count ?? 0);
        activeStudents = s.count ?? 0;
      }

      setState({
        loading: false, error: null, todayKind: info.kind, todayTitles: info.events.map((e) => e.title),
        monthDiaryCount: dc.count ?? 0, pendingApprovals, activeStudents, recentDiary, upcomingPlans,
      });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: err instanceof Error ? err.message : "Unknown error" }));
    }
  }, [orgId, userId, isStaff]);

  useEffect(() => {
    void load();
  }, [load]);

  return { ...state, reload: load };
}
