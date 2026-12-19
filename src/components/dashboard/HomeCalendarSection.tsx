import { useEffect, useMemo, useState } from "react";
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

interface RawCalEvent {
  id: string;
  title: string;
  description: string | null;
  event_type: string | null;
  start_date: string;
  end_date: string | null;
  is_teaching_off: boolean | null;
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
  const { tx } = useT();
  const navigate = useNavigate();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const system = useActiveYearSystem(orgId);

  const [events, setEvents] = useState<CalEvent[]>([]);
  const [weeklyOff, setWeeklyOff] = useState<number[]>([6]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) {
      setEvents([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    Promise.all([
      supabase
        .from("calendar_events")
        .select("id,title,description,event_type,start_date,end_date,is_teaching_off,campus_open,is_active")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .order("start_date", { ascending: true }),
      supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle(),
    ]).then(([evRes, setRes]) => {
      if (!alive) return;
      const rows = asRows<RawCalEvent>(evRes.data);
      setEvents(
        rows.map((r) => ({
          id: r.id,
          title: r.title,
          description: r.description ?? "",
          eventType: r.event_type ?? "campus",
          startDate: r.start_date,
          endDate: r.end_date,
          teachingOff: Boolean(r.is_teaching_off),
          campusOpen: Boolean(r.campus_open),
        })),
      );
      const days = (setRes.data as { weekly_off_days?: number[] } | null)?.weekly_off_days;
      if (Array.isArray(days) && days.length > 0) setWeeklyOff(days);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [orgId]);

  const today = todayIso();

  const upcoming = useMemo(() => {
    return events
      .filter((e) => (e.endDate ?? e.startDate) >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 6);
  }, [events, today]);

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
        <button
          type="button"
          onClick={() => navigate("/calendar/annual")}
          className="text-sm font-medium text-brand hover:underline"
        >
          {tx("पूरा क्यालेन्डर", "Open full calendar")}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Compact Campus Annual Calendar */}
        <div className="min-w-0 lg:col-span-8">
          <CalendarGrid compact events={events} weeklyOff={weeklyOff} system={system} />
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
                      onClick={() => navigate("/calendar/annual")}
                      className="flex w-full items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800"
                    >
                      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconCls}`}>
                        <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{e.title}</p>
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
