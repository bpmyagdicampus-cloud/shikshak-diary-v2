import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { classifyDay, todayIso, weekdayOf, type CalEvent, type DayKind } from "../lib/calendarDays";
import CalendarGrid from "../components/calendar/CalendarGrid";
import { useActiveYearSystem } from "../hooks/useActiveYearSystem";

/** गृहपृष्ठ: क्याम्पसको परिचय, आजको स्थिति, र क्यालेन्डर */

interface Org {
  id: string;
  name: string;
  name_en: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  established_on: string | null;
  logo_url: string | null;
}

const WEEK: { ne: string; en: string }[] = [
  { ne: "आइतबार", en: "Sunday" }, { ne: "सोमबार", en: "Monday" }, { ne: "मंगलबार", en: "Tuesday" },
  { ne: "बुधबार", en: "Wednesday" }, { ne: "बिहिबार", en: "Thursday" }, { ne: "शुक्रबार", en: "Friday" },
  { ne: "शनिबार", en: "Saturday" },
];

const STATUS_STYLE: Record<DayKind, { cls: string; ne: string; en: string }> = {
  class: { cls: "bg-emerald-500", ne: "नियमित कक्षा हुने दिन", en: "Regular class day" },
  event: { cls: "bg-blue-500", ne: "कार्यक्रम", en: "Event" },
  holiday: { cls: "bg-red-500", ne: "पठनपाठन बन्द (बिदा)", en: "No teaching (holiday)" },
  weekly_off: { cls: "bg-red-300", ne: "साप्ताहिक बिदा", en: "Weekly off" },
};

export default function Dashboard() {
  const { tx, pick, lang } = useT();
  const { profile } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const system = useActiveYearSystem(orgId);

  const [org, setOrg] = useState<Org | null>(null);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [weeklyOff, setWeeklyOff] = useState<number[]>([6]);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const [o, e, s] = await Promise.all([
        supabase.from("organizations").select("id,name,name_en,address,phone,email,website,established_on,logo_url").eq("id", orgId).maybeSingle(),
        supabase.from("calendar_events").select("id,title,event_type,teaching_off,campus_open,start_date,end_date,is_active").eq("org_id", orgId).order("start_date"),
        supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle(),
      ]);
      setOrg((o.data as Org | null) ?? null);
      setEvents(
        asRows<{ id: string; title: string; event_type: string; teaching_off: boolean; campus_open: boolean; start_date: string; end_date: string | null; is_active: boolean }>(e.data).filter((x) => x.is_active).map((x) => ({
          id: x.id, title: x.title, eventType: x.event_type, teachingOff: x.teaching_off, campusOpen: x.campus_open,
          startDate: x.start_date, endDate: x.end_date,
        }))
      );
      if (s.data) setWeeklyOff((s.data as { weekly_off_days: number[] }).weekly_off_days ?? [6]);
    })();
  }, [orgId]);

  const today = todayIso();
  const todayInfo = useMemo(() => classifyDay(today, weeklyOff, events), [today, weeklyOff, events]);
  const upcoming = useMemo(
    () => events.filter((e) => (e.endDate ?? e.startDate) >= today).slice(0, 6),
    [events, today]
  );

  const hour = new Date().getHours();
  const greet = hour < 12 ? tx("शुभ प्रभात", "Good morning") : hour < 17 ? tx("शुभ दिन", "Good afternoon") : tx("शुभ सन्ध्या", "Good evening");
  const weekday = WEEK[weekdayOf(today)];
  const campusName = org ? pick(org.name, org.name_en) : "";
  const initials = campusName.split(" ").slice(0, 2).map((w) => w[0] ?? "").join("");
  const status = STATUS_STYLE[todayInfo.kind];

  return (
    <div className="space-y-6">
      {/* क्याम्पस कार्ड */}
      <section className="overflow-hidden rounded-2xl bg-white shadow">
        <div className="h-2 bg-brand" />
        <div className="flex flex-wrap items-center gap-6 p-6">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            {org?.logo_url ? (
              <img src={org.logo_url} alt={campusName} className="h-full w-full object-contain" />
            ) : (
              <span className="text-2xl font-bold text-brand">{initials}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold text-slate-900">{campusName || tx("क्याम्पस छनोट गर्नुहोस्", "Select a campus")}</h1>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
              {org?.address && <span>📍 {org.address}</span>}
              {org?.phone && <span>📞 {org.phone}</span>}
              {org?.email && <span>✉️ {org.email}</span>}
              {org?.website && <span>🌐 {org.website}</span>}
              {org?.established_on && <span>🏛️ {tx("स्थापना", "Est.")} {displayDate(org.established_on, datePref)}</span>}
            </div>
          </div>
          <div className="rounded-xl bg-brand px-5 py-4 text-white">
            <div className="text-sm opacity-90">{greet}, {profile?.full_name || ""}</div>
            <div className="text-lg font-bold">{lang === "ne" ? weekday.ne : weekday.en}</div>
            <div className="text-sm opacity-90">{displayDate(today, datePref)}</div>
          </div>
        </div>
      </section>

      {/* आजको स्थिति */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="card flex items-center gap-4">
          <span className={`inline-block h-10 w-10 rounded-full ${status.cls}`} />
          <div>
            <div className="text-xs text-slate-500">{tx("आजको स्थिति", "Today's status")}</div>
            <div className="font-semibold">{lang === "ne" ? status.ne : status.en}</div>
            {todayInfo.events.length > 0 && <div className="text-xs text-slate-500">{todayInfo.events.map((e) => e.title).join(", ")}</div>}
          </div>
        </div>
        <div className="card md:col-span-2">
          <div className="mb-2 font-semibold">{tx("आगामी कार्यक्रम", "Upcoming events")}</div>
          {upcoming.length === 0 && <p className="text-sm text-slate-500">{tx("कुनै आगामी कार्यक्रम छैन।", "No upcoming events.")}</p>}
          <ul className="space-y-1 text-sm">
            {upcoming.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${e.teachingOff ? "bg-red-500" : "bg-blue-500"}`} />
                <span className="font-medium">{e.title}</span>
                <span className="text-xs text-slate-500">{displayDate(e.startDate, datePref)}{e.endDate && e.endDate !== e.startDate ? ` → ${displayDate(e.endDate, datePref)}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* क्यालेन्डर */}
      <section className="card">
        <div className="mb-3 font-semibold">{tx("क्यालेन्डर", "Calendar")}</div>
        <CalendarGrid events={events} weeklyOff={weeklyOff} system={system} />
      </section>
    </div>
  );
}
