import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Zap } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { displayDate } from "../../lib/dates";
import { daysBetween, todayIso, type CalEvent } from "../../lib/calendarDays";
import { useActiveYearSystem } from "../../hooks/useActiveYearSystem";
import CalendarGrid from "../calendar/CalendarGrid";

interface TaggedCalEvent extends CalEvent {
  source: "campus" | "dept";
  classLabel?: string | null;
}

interface RawDeptItem {
  id: string;
  calendar_id?: string | null;
  class_id?: string | null;
  item_type: string;
  title: string;
  title_en?: string | null;
  start_date: string | null;
  end_date: string | null;
  is_tba?: boolean | null;
  show_on_home?: boolean | null;
  notes: string | null;
}

interface RawCalEvent {
  id: string;
  title: string;
  title_en?: string | null;
  notes: string | null;
  notes_en?: string | null;
  event_type: string | null;
  start_date: string;
  end_date: string | null;
  teaching_off: boolean | null;
  campus_open: boolean | null;
  is_active: boolean | null;
}

const ICON_TONE: Record<string, string> = {
  holiday: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300",
  exam: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300",
  department: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300",
  campus: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300",
};

/** Home page: Campus Annual Calendar (left) + live Upcoming Events from annual calendar (right) */
export default function HomeCalendarSection() {
  const { tx, pick } = useT();
  const navigate = useNavigate();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const system = useActiveYearSystem(orgId);

  const [events, setEvents] = useState<TaggedCalEvent[]>([]);
  const [scope, setScope] = useState<"all" | "campus" | "dept">("all");
  const [weeklyOff, setWeeklyOff] = useState<number[]>([6]);
  const [loading, setLoading] = useState(true);

  const loadCalendar = useCallback(async () => {
    if (!orgId) {
      setEvents([]);
      setLoading(false);
      return;
    }
    const [evRes, setRes, calRes, clsRes] = await Promise.all([
      supabase
        .from("calendar_events")
        .select("id,title,title_en,notes,notes_en,event_type,start_date,end_date,teaching_off,campus_open,is_active")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .order("start_date", { ascending: true }),
      supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle(),
      supabase.from("academic_calendars").select("id").eq("org_id", orgId),
      supabase.from("classes").select("id,name,name_en").eq("org_id", orgId),
    ]);
    const classMap = new Map<string, string>();
    for (const c of asRows<{ id: string; name: string; name_en: string | null }>(clsRes.data)) {
      classMap.set(c.id, pick(c.name, c.name_en));
    }
    let rawData: unknown = evRes.data;
    if (evRes.error) {
      const fb = await supabase
        .from("calendar_events")
        .select("id,title,notes,event_type,start_date,end_date,teaching_off,campus_open,is_active")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .order("start_date", { ascending: true });
      rawData = fb.data;
    }
    const campusTagged: TaggedCalEvent[] = asRows<RawCalEvent>(rawData).map((r) => ({
      id: r.id,
      title: pick(r.title, r.title_en ?? null),
      description: pick(r.notes ?? "", r.notes_en ?? null),
      eventType: r.teaching_off ? "holiday" : new RegExp("exam|\\u092a\\u0930\\u0940\\u0915\\u094d\\u0937\\u093e", "i").test(`${r.title} ${r.title_en ?? ""}`) ? "exam" : (r.event_type ?? "event"),
      startDate: r.start_date,
      endDate: r.end_date,
      teachingOff: Boolean(r.teaching_off),
      campusOpen: Boolean(r.campus_open),
      source: "campus",
    }));

    let deptTagged: TaggedCalEvent[] = [];
    const calIds = asRows<{ id: string }>(calRes.data).map((c) => c.id);
    if (calIds.length > 0) {
      let diRes = await supabase
        .from("academic_calendar_items")
        .select("id,calendar_id,class_id,item_type,title,title_en,start_date,end_date,is_tba,show_on_home,notes")
        .in("calendar_id", calIds);
      if (diRes.error) {
        const fb = await supabase
          .from("academic_calendar_items")
          .select("id,item_type,title,start_date,end_date,notes")
          .in("calendar_id", calIds);
        diRes = fb as typeof diRes;
      }
      deptTagged = asRows<RawDeptItem>(diRes.data)
        .filter((d) => !d.is_tba && d.show_on_home !== false && Boolean(d.start_date))
        .map((d) => ({
          id: `dept_${d.id}`,
          title: pick(d.title, d.title_en ?? null),
          description: d.notes ?? "",
          eventType: d.item_type === "winter_vacation" || d.item_type === "summer_vacation" ? "holiday" : d.item_type === "internal_exam" || d.item_type === "result_publish" ? "exam" : "department",
          startDate: d.start_date as string,
          endDate: d.end_date,
          teachingOff: d.item_type === "winter_vacation" || d.item_type === "summer_vacation",
          campusOpen: false,
          source: "dept",
          classLabel: d.class_id ? (classMap.get(d.class_id) ?? null) : tx("सबै कक्षा", "All classes"),
        }));
    }

    setEvents([...campusTagged, ...deptTagged]);
    const days = (setRes.data as { weekly_off_days?: number[] } | null)?.weekly_off_days;
    if (Array.isArray(days) && days.length > 0) setWeeklyOff(days);
    setLoading(false);
  }, [orgId, pick, tx]);

  useEffect(() => {
    setLoading(true);
    void loadCalendar();
    const onRefresh = () => { void loadCalendar(); };
    const onVis = () => { if (document.visibilityState === "visible") void loadCalendar(); };
    window.addEventListener("shikshak:calendar-updated", onRefresh);
    window.addEventListener("focus", onRefresh);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("shikshak:calendar-updated", onRefresh);
      window.removeEventListener("focus", onRefresh);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [loadCalendar]);

  const today = todayIso();

  const filteredEvents = useMemo(
    () => (scope === "all" ? events : events.filter((e) => e.source === scope)),
    [events, scope]
  );

  const upcoming = useMemo(() => {
    return filteredEvents
      .filter((e) => (e.endDate ?? e.startDate) >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 6);
  }, [filteredEvents, today]);

  const relativeLabel = (startIso: string) => {
    const diff = daysBetween(today, startIso);
    if (diff <= 0) return tx("आज", "Today");
    if (diff === 1) return tx("भोलि", "Tomorrow");
    return `${tx(`${diff} दिनमा`, `in ${diff} days`)}`;
  };

  return (
    <section className="home-box bg-white p-4 sm:p-5 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
            <CalendarDays className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {tx("क्याम्पस वार्षिक क्यालेन्डर", "Campus Annual Calendar")}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            <button type="button" onClick={() => setScope("all")} className={`rounded-md px-2.5 py-1 font-medium ${scope === "all" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-200" : "text-slate-600 dark:text-slate-300"}`}>{tx("सबै", "All")}</button>
            <button type="button" onClick={() => setScope("campus")} className={`rounded-md px-2.5 py-1 font-medium ${scope === "campus" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-200" : "text-slate-600 dark:text-slate-300"}`}>{tx("क्याम्पस", "Campus")}</button>
            <button type="button" onClick={() => setScope("dept")} className={`rounded-md px-2.5 py-1 font-medium ${scope === "dept" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-200" : "text-slate-600 dark:text-slate-300"}`}>{tx("विभागीय", "Dept")}</button>
          </div>
          <button
            type="button"
            onClick={() => navigate("/setup/annual-calendar")}
          className="text-sm font-medium text-brand hover:underline"
        >
          {tx("पूरा क्यालेन्डर", "Open full calendar")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Compact Campus Annual Calendar */}
        <div className="min-w-0 lg:col-span-8">
          <CalendarGrid compact events={filteredEvents} weeklyOff={weeklyOff} system={system} />
        </div>

        {/* Right: Upcoming Events from Annual Calendar */}
        <aside className="min-w-0 lg:col-span-4 lg:border-l lg:border-slate-200 lg:pl-5 dark:lg:border-slate-800">
          <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100">
            <Zap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("आगामी कार्यक्रमहरू", "Upcoming Events")}
          </h3>

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 w-full rounded-xl" />)}
            </div>
          ) : upcoming.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {tx("वार्षिक क्यालेन्डरमा आगामी कार्यक्रम दर्ता गरिएको छैन।", "No upcoming events added to the annual calendar yet.")}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {upcoming.map((e) => {
                const diff = daysBetween(today, e.startDate);
                const iconCls = e.teachingOff
                  ? ICON_TONE.holiday
                  : ICON_TONE[e.eventType] ?? ICON_TONE.campus;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => navigate("/setup/annual-calendar")}
                      className="flex w-full items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800"
                    >
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconCls}`}>
                        <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{e.title}</p>
                          {e.source === "dept" && e.classLabel && (
                            <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200">
                              {e.classLabel}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="num">
                            {displayDate(e.startDate, datePref)}
                            {e.endDate && e.endDate !== e.startDate ? ` – ${displayDate(e.endDate, datePref)}` : ""}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              diff <= 0
                                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                                : diff <= 3
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                  : "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {relativeLabel(e.startDate)}
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}
