import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { todayIso } from "../lib/calendarDays";

export interface LocalWeather {
  tempC: number;
  weatherCode: number;
  place: string;
}

const DEFAULT_COORDS = { lat: 28.3446, lon: 83.5624, place: "Beni, Myagdi" };

export function useLocalWeather(): LocalWeather | null {
  const [weather, setWeather] = useState<LocalWeather | null>(null);

  useEffect(() => {
    let alive = true;
    const fetchMeteo = async (lat: number, lon: number, place: string) => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`,
        );
        if (!res.ok) return;
        const json = await res.json();
        const t = json?.current?.temperature_2m;
        const code = json?.current?.weather_code;
        if (alive && typeof t === "number") {
          setWeather({ tempC: Math.round(t), weatherCode: typeof code === "number" ? code : 0, place });
        }
      } catch {
        // Silent fallback when offline
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void fetchMeteo(pos.coords.latitude, pos.coords.longitude, DEFAULT_COORDS.place);
        },
        () => {
          void fetchMeteo(DEFAULT_COORDS.lat, DEFAULT_COORDS.lon, DEFAULT_COORDS.place);
        },
        { timeout: 3500, maximumAge: 600_000 },
      );
    } else {
      void fetchMeteo(DEFAULT_COORDS.lat, DEFAULT_COORDS.lon, DEFAULT_COORDS.place);
    }

    return () => {
      alive = false;
    };
  }, []);

  return weather;
}

export interface CourseCompletionItem {
  id: string;
  classLabel: string;
  subjectLabel: string;
  done: number;
  planned: number;
  classesCount: number;
  pct: number;
}

export interface CourseCompletionSummary {
  items: CourseCompletionItem[];
  totalDone: number;
  totalPlanned: number;
  totalPct: number;
  totalDiaryCount: number;
  loading: boolean;
}

export function useTeacherCourseSummary(userId: string | null): CourseCompletionSummary {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [state, setState] = useState<CourseCompletionSummary>({
    items: [],
    totalDone: 0,
    totalPlanned: 0,
    totalPct: 0,
    totalDiaryCount: 0,
    loading: true,
  });

  useEffect(() => {
    if (!userId || !orgId) {
      setState({ items: [], totalDone: 0, totalPlanned: 0, totalPct: 0, totalDiaryCount: 0, loading: false });
      return;
    }
    let alive = true;
    (async () => {
      const csRes = await supabase
        .from("class_subjects")
        .select("id,total_lh,classes(name),subjects(name,name_en,code)")
        .eq("org_id", orgId)
        .eq("teacher_user_id", userId)
        .is("archived_at", null);

      type RawCs = {
        id: string;
        total_lh: number | string | null;
        classes: { name: string } | { name: string }[] | null;
        subjects: { name: string; name_en: string | null; code: string | null } | { name: string; name_en: string | null; code: string | null }[] | null;
      };
      const csRows = asRows<RawCs>(csRes.data);
      const ids = csRows.map((c) => c.id);

      const diaryRes = ids.length
        ? await supabase
            .from("diary_entries")
            .select("class_subject_id,lh")
            .eq("org_id", orgId)
            .eq("teacher_user_id", userId)
            .in("class_subject_id", ids)
        : { data: [] };

      const doneMap = new Map<string, number>();
      const cntMap = new Map<string, number>();
      const diaryRows = asRows<{ class_subject_id: string; lh: number | string }>(diaryRes.data);
      for (const d of diaryRows) {
        doneMap.set(d.class_subject_id, (doneMap.get(d.class_subject_id) ?? 0) + (Number(d.lh) || 0));
        cntMap.set(d.class_subject_id, (cntMap.get(d.class_subject_id) ?? 0) + 1);
      }

      let totalDone = 0;
      let totalPlanned = 0;
      const items: CourseCompletionItem[] = csRows.map((cs) => {
        const cls = Array.isArray(cs.classes) ? cs.classes[0] : cs.classes;
        const sub = Array.isArray(cs.subjects) ? cs.subjects[0] : cs.subjects;
        const done = Math.round((doneMap.get(cs.id) ?? 0) * 10) / 10;
        const planned = Math.round((Number(cs.total_lh) || 0) * 10) / 10;
        const pct = planned > 0 ? Math.min(100, Math.round((done / planned) * 100)) : 0;
        totalDone += done;
        totalPlanned += planned;
        return {
          id: cs.id,
          classLabel: cls?.name ?? "—",
          subjectLabel: [sub?.name_en || sub?.name || "—", sub?.code].filter(Boolean).join(" "),
          done,
          planned,
          classesCount: cntMap.get(cs.id) ?? 0,
          pct,
        };
      });

      totalDone = Math.round(totalDone * 10) / 10;
      totalPlanned = Math.round(totalPlanned * 10) / 10;
      const totalPct = totalPlanned > 0 ? Math.min(100, Math.round((totalDone / totalPlanned) * 100)) : 0;

      if (alive) {
        setState({
          items,
          totalDone,
          totalPlanned,
          totalPct,
          totalDiaryCount: diaryRows.length,
          loading: false,
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [userId, orgId]);

  return state;
}

export function useOpenSqcCount(): number {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    supabase
      .from("sqc_issues")
      .select("id,status,is_active")
      .eq("org_id", orgId)
      .in("status", ["open", "in_review"])
      .then(({ data }) => {
        if (!alive) return;
        const rows = asRows<{ id: string; is_active?: boolean }>(data).filter((r) => r.is_active !== false);
        setCount(rows.length);
      });
    return () => {
      alive = false;
    };
  }, [orgId]);

  return count;
}

export interface LeaveNoticeRow {
  id: string;
  teacherName: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export function useActiveLeavesNotice(): LeaveNoticeRow[] {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [rows, setRows] = useState<LeaveNoticeRow[]>([]);

  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    const today = todayIso();
    (async () => {
      const res = await supabase
        .from("leave_requests")
        .select("id,user_id,leave_type,start_date,end_date,reason,status")
        .eq("org_id", orgId)
        .eq("status", "approved")
        .gte("end_date", today)
        .order("start_date", { ascending: true })
        .limit(8);

      const list = asRows<{ id: string; user_id: string; leave_type: string; start_date: string; end_date: string; reason: string; is_active?: boolean }>(res.data)
        .filter((r) => r.is_active !== false);
      const uIds = [...new Set(list.map((x) => x.user_id))];
      const profRes = uIds.length
        ? await supabase.from("profiles").select("id,full_name,email").in("id", uIds)
        : { data: [] };
      const profMap = new Map(asRows<{ id: string; full_name: string; email: string | null }>(profRes.data).map((p) => [p.id, p.full_name || p.email || "—"]));

      if (alive) {
        setRows(
          list.map((x) => ({
            id: x.id,
            teacherName: profMap.get(x.user_id) ?? "—",
            leaveType: x.leave_type,
            startDate: x.start_date,
            endDate: x.end_date,
            reason: x.reason ?? "",
          })),
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [orgId]);

  return rows;
}
