import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTeacher, presentCountOf } from "@/lib/store";
import { looksLikeSameEvent } from "@/lib/events";
import { todayBs, fmtBs, inRange, normBs, weekday } from "@/lib/bs";
import { Clock } from "lucide-react";
import { pct, totalLhDone } from "@/lib/progress";
import { ACT_CATS } from "@/lib/constants";
import { Dt } from "@/components/app/ui";
import { LeaveNotices } from "@/components/app/LeaveNotices";
import { useCloud, isStaff } from "@/lib/cloud";
import { weeklyOffOf, WEEKDAY_FULL } from "@/lib/migrate";
import { RepHome } from "@/components/home/RepHome";
import { BsMonthCalendar } from "@/components/home/BsMonthCalendar";
import { Button } from "@/components/ui/button";
import * as C from "@/lib/campus";
import * as D from "@/lib/dm";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Shikshak Diary — शिक्षक डायरी" },
      {
        name: "description",
        content:
          "Daily teaching diary, lesson plans, student attendance, assessments and printable monthly reports for teachers in Nepal.",
      },
      { property: "og:title", content: "Shikshak Diary — शिक्षक डायरी" },
      {
        property: "og:description",
        content: "Daily teaching diary, lesson plans, attendance, assessments and monthly reports.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

/** Current Bikram Sambat year (approximate: AD + 57). */
const bsYearNow = () => new Date().getFullYear() + 57;
/** A calendar row is usable only when its dates carry a plausible BS year (a saved AD year such as 2026 is rejected). */
const sanePeriod = (e: { from: string; to?: string }) => {
  const okYear = (d: string) => {
    const y = parseInt(normBs(d).slice(0, 4), 10);
    return !!y && Math.abs(y - bsYearNow()) <= 5;
  };
  return okYear(e.from) && (!e.to || okYear(e.to)) && normBs(e.to || e.from) >= normBs(e.from);
};
/** True only on the day(s) the event itself runs. */
const onDay = (e: { from: string; to?: string }, day: string) =>
  sanePeriod(e) && normBs(day) >= normBs(e.from) && normBs(day) <= normBs(e.to || e.from);

/** Small live clock beside the date; shows this device's local time (updates every second). */
function LocalClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-bold tabular-nums text-white shadow-sm sm:text-sm"
      title="स्थानीय समय · Local time"
    >
      <Clock size={14} aria-hidden />
      {now
        ? now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true })
        : "--:--:--"}
    </span>
  );
}

function HomeStaff() {
  const { profile, data } = useTeacher();
  const cl = useCloud();
  const lk = C.useLookup();
  const [actSum, setActSum] = useState<D.ActionSummary | null>(null);
  const [campusEvents, setCampusEvents] = useState<D.CampusAnnualEvent[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const today = todayBs();
  /** Weekday of today in English (e.g. Wednesday), shown with the date. */
  const todayWd = WEEKDAY_FULL[weekday(today)] ?? "";
  // Publish this teacher's course completion for the class representatives (see docs/phase6/51).
  const progressSig = data.classes
    .filter((c) => !c.closed)
    .map(
      (c) =>
        `${c.name}|${c.subject}|${c.code}|${c.totalLh}|${totalLhDone(data.diary, c.id)}|${data.diary.filter((e) => e.classId === c.id).length}`,
    )
    .join(";");
  useEffect(() => {
    if (!profile || !progressSig) return;
    const rows = data.classes
      .filter((c) => !c.closed)
      .map((c) => {
        const done = totalLhDone(data.diary, c.id);
        const total = Number(c.totalLh) || 0;
        return {
          class_name: c.name,
          subject: c.subject || "",
          code: c.code || "",
          total_lh: total,
          taught_lh: done,
          pct: pct(done, total),
          classes_taken: data.diary.filter((e) => e.classId === c.id).length,
        };
      });
    void D.publishCourseProgress(rows, profile.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progressSig, profile?.name]);
  const admin = cl.roles.includes("admin");
  const headDepts = lk.heads.filter((h) => h.user_id === cl.userId).map((h) => h.department_id);

  useEffect(() => {
    let live = true;
    void D.loadCampusAnnualEvents().then((evList) => {
      if (live) {
        setCampusEvents(evList);
        setCalendarLoading(false);
      }
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (cl.status !== "ready" || !cl.userId) {
      setActSum(null);
      return;
    }
    void D.loadActionSummary(cl.userId, admin, headDepts).then(setActSum);
  }, [cl.status, cl.userId, admin, headDepts.join(",")]);

  if (!profile) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="panel py-10">
          <img
            src="/icon-192.png"
            alt="शिक्षक डायरी"
            className="mx-auto mb-3 h-16 w-16 rounded-2xl shadow-sm"
          />
          <h1 className="font-display text-4xl text-primary sm:text-5xl">Shikshak Diary</h1>
          <p className="mt-1 text-sm font-semibold tracking-wide text-muted-foreground">
            Teacher's Diary · Academic Management System
          </p>
          <p className="mx-auto mt-3 max-w-md text-xs text-muted-foreground sm:text-sm">
            दैनिक शिक्षण अभिलेख, पाठ योजना, विद्यार्थी हाजिरी, मूल्याङ्कन र मासिक प्रतिवेदन व्यवस्थापन प्रणाली।
          </p>
          <Link to="/profiles" className="btn mt-6">
            सुरु गर्नुहोस् — शिक्षक प्रोफाइल छान्नुहोस् →
          </Link>
          <p className="mt-6 text-xs text-muted-foreground">
            © 2026 Shikshak Diary. Developed by Bishnu Acharya. All rights reserved.
          </p>
        </div>
      </main>
    );
  }

  // Combine Admin's Campus Annual Calendar events + local events with strict deduplication
  const allRawEvents = [
    ...campusEvents.map((e) => ({
      id: e.id,
      title: e.title.trim(),
      type: e.event_type,
      from: e.from_date,
      to: e.to_date || "",
      desc: e.description,
      isCloud: true,
    })),
    ...data.cal.map((c) => ({
      id: c.id,
      title: c.title.trim(),
      type: c.type,
      from: c.from,
      to: c.to || "",
      desc: "",
      isCloud: false,
    })),
  ];

  const mergedAnnualEventsMap = new Map<string, (typeof allRawEvents)[0]>();
  for (const e of allRawEvents) {
    if (!e.title || !e.from) continue;
    const key = `${e.title.toLowerCase()}|${e.from}|${e.to || ""}`;
    if (!mergedAnnualEventsMap.has(key)) {
      mergedAnnualEventsMap.set(key, e);
    }
  }
  const mergedAnnualEvents = Array.from(mergedAnnualEventsMap.values()).sort(
    (a, b) =>
      (sanePeriod(a) ? 0 : 1) - (sanePeriod(b) ? 0 : 1) ||
      normBs(a.from).localeCompare(normBs(b.from)),
  );

  // Exact unique events active for today:
  const todayEvMap = new Map<string, (typeof mergedAnnualEvents)[0]>();
  for (const e of mergedAnnualEvents) {
    if (onDay(e, today)) {
      const k = e.title.toLowerCase();
      if (!todayEvMap.has(k)) {
        todayEvMap.set(k, e);
      }
    }
  }
  const todayEv = Array.from(todayEvMap.values());

  const upcomingReminders = [
    ...data.reminders
      .filter((r) => r.date >= today && r.status !== "Done")
      .map((r) => ({ d: r.date, t: `${r.time ? r.time + " · " : ""}${r.title}`, k: "Reminder" })),
    ...data.plans
      .filter((p) => p.date >= today && p.status !== "Done")
      .map((p) => ({ d: p.date, t: `${p.type}: ${p.title}`, k: "Plan" })),
  ]
    .sort((a, b) => a.d.localeCompare(b.d))
    .slice(0, 8);

  const actCounts = ACT_CATS.map(
    (c) => [c, data.acts.filter((a) => a.category === c).length] as const,
  ).filter(([, n]) => n > 0);

  const hasAlerts =
    !!actSum &&
    (actSum.submittedPlans > 0 ||
      actSum.pendingBudgetLines > 0 ||
      actSum.pendingRevisions > 0 ||
      actSum.myAssignedActivities > 0 ||
      actSum.pendingSqcReports > 0);

  // KPI metrics
  const openClasses = data.classes.filter((c) => !c.closed);
  const totalPlannedLh = openClasses.reduce((sum, c) => sum + (Number(c.totalLh) || 0), 0);
  const totalDoneLh = openClasses.reduce((sum, c) => sum + totalLhDone(data.diary, c.id), 0);
  const overallCoursePct = pct(totalDoneLh, totalPlannedLh);
  const todayDiaryEntries = data.diary.filter((d) => d.date === today);
  const todayLhCount = todayDiaryEntries.reduce(
    (sum, d) => sum + (d.notHeld ? 0 : Number(d.lh) || 0),
    0,
  );
  /** One short line per class taught today. */
  const todayLines = todayDiaryEntries.map((e) => {
    const c = data.classes.find((x) => x.id === e.classId);
    return {
      id: e.id,
      cls: [c?.name, c?.subject].filter(Boolean).join(" · ") || "Class",
      topic: (e.topic || "").trim(),
      lh: Number(e.lh) || 0,
      notHeld: e.notHeld,
      present: presentCountOf(e),
      total: e.total || 0,
    };
  });
  /** Pending reminders from today onwards; the Today's Diary card shows them only when there are any. */
  const pendingReminders = data.reminders
    .filter((r) => r.date >= today && r.status !== "Done")
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""))
    .slice(0, 3);
  const barColor = (p: number) =>
    p >= 67 ? "bg-emerald-500" : p >= 34 ? "bg-sky-500" : "bg-amber-500";

  return (
    <main className="mx-auto w-full max-w-[1800px] px-2.5 py-4 sm:px-3 sm:py-5 lg:px-4 xl:px-5">
      {/* Hero Banner: Large Campus Name + Campus Address underneath */}
      <section className="relative mb-5 overflow-hidden rounded-2xl border border-hero-border bg-gradient-to-br from-hero-1 via-hero-2 to-hero-3 p-4 text-foreground shadow-lg shadow-primary/10 sm:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full bg-card/60 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 left-1/3 size-72 rounded-full bg-card/45 blur-3xl"
        />
        <div className="relative flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-primary sm:text-3xl">
              {profile.campus || "MYAGDI MULTIPLE CAMPUS"}
            </h1>
            {profile.address && (
              <div className="text-xs font-medium text-primary/90 sm:text-sm">
                📍 {profile.address}
              </div>
            )}

            <div className="mt-2 border-t border-primary/15 pt-2">
              <div className="text-lg font-bold text-foreground sm:text-xl">{profile.name}</div>
              <div className="text-xs text-foreground/80 sm:text-sm">
                {profile.designation}
                {profile.dept && ` · ${profile.dept}`}
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-foreground/80 sm:text-sm">
              <span className="rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 px-3.5 py-1 text-base font-extrabold text-white shadow-md sm:text-xl">
                {todayWd ? `${todayWd}, ` : ""}
                {fmtBs(today)}
              </span>
              <LocalClock />
              {todayEv.map((e) => {
                const isHol = /holiday|बिदा|vacation/i.test(e.type);
                return (
                  <span
                    key={e.id}
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-bold shadow-sm ${
                      isHol ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-primary/25 bg-primary/10 text-primary"
                    }`}
                  >
                    {isHol ? `${e.title} (${e.type})` : `आजको विशेष कार्यक्रम: ${e.title}`}
                  </span>
                );
              })}
              {admin && !todayEv.some((e) => !/holiday|बिदा|vacation/i.test(e.type)) && (
                <Link
                  to="/setup"
                  search={{ tab: "calendar", add: "1" }}
                  title="नयाँ कार्यक्रम थप्ने पूरा फाराममा जानुहोस् (एडमिन मात्र)"
                  className="rounded-full border border-primary/25 bg-card/70 px-2.5 py-0.5 text-xs font-bold text-primary shadow-sm hover:bg-card"
                >
                  आजको विशेष कार्यक्रम: छैन · + थप्नुहोस्
                </Link>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link to="/diary" className="btn shadow-md">
              + Today's diary
            </Link>
            <Link
              to="/records"
              search={{ tab: "notes", add: "1" }}
              className="btn-soft !bg-card/80 !text-primary hover:!bg-card"
            >
              + Today's note
            </Link>
            <Link
              to="/reports"
              className="btn-soft !bg-card/80 !text-primary hover:!bg-card"
            >
              Monthly report
            </Link>
            <Link
              to="/department"
              className="btn-soft !bg-card/80 !text-primary hover:!bg-card"
            >
              Department
            </Link>
            <Link
              to="/sqc"
              className="btn-soft !bg-card/80 !text-primary hover:!bg-card"
            >
              SQC
            </Link>
          </div>
        </div>
      </section>

      {/* Course completion (per class) + Today's diary summary */}
      <section className="mb-5 grid gap-3 lg:grid-cols-5">
        <div className="kpi-card min-w-0 border-t-4 !border-t-teal-500 bg-gradient-to-br from-white via-white to-teal-50 lg:col-span-3">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <Link
              to="/reports"
              search={{ tab: "progress" }}
              className="truncate text-sm font-bold text-foreground hover:underline"
            >
              कुल कोर्स प्रगति · Course completion
            </Link>
            <span className="shrink-0 text-lg font-extrabold text-teal-700">
              {overallCoursePct}%{" "}
              <span className="text-xs font-normal text-muted-foreground">
                ({totalDoneLh}/{totalPlannedLh} LH)
              </span>
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {openClasses.map((c) => {
              const done = totalLhDone(data.diary, c.id);
              const p = pct(done, c.totalLh);
              const n = data.diary.filter((e) => e.classId === c.id).length;
              return (
                <Link
                  to="/reports"
                  search={{ tab: "progress" }}
                  key={c.id}
                  className="block min-w-0 rounded-lg border border-border/70 bg-white/80 px-3 py-2 transition hover:border-teal-500 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-foreground">{c.name}</div>
                      <div className="truncate text-xs text-muted-foreground">
                        {c.subject} {c.code}
                      </div>
                    </div>
                    <span className="shrink-0 text-sm font-extrabold text-primary">{p}%</span>
                  </div>
                  <div className="my-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${barColor(p)}`}
                      style={{ width: `${Math.max(p, done > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {done} / {c.totalLh} LH · {n} classes taken
                  </div>
                </Link>
              );
            })}
            {!openClasses.length && (
              <p className="col-span-full text-sm text-muted-foreground">
                No classes yet — add your classes in{" "}
                <Link to="/setup" className="underline">
                  Setup
                </Link>
                .
              </p>
            )}
          </div>
        </div>

        <div className="kpi-card flex min-w-0 flex-col border-t-4 !border-t-amber-400 bg-gradient-to-br from-white via-white to-amber-50 lg:col-span-2">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <Link
              to="/diary"
              className="truncate text-sm font-bold text-foreground hover:underline"
            >
              आजको अध्यापन · Today's Diary
            </Link>
            <span className="chip shrink-0 !border-amber-300 !bg-amber-100 text-amber-900">
              {todayDiaryEntries.length} कक्षा · {todayLhCount} LH
            </span>
          </div>
          {todayLines.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {todayLines.map((l) => (
                <li
                  key={l.id}
                  className="flex items-baseline justify-between gap-2 rounded-md bg-white/80 px-2 py-1"
                >
                  <span
                    className="min-w-0 truncate"
                    title={`${l.cls}${l.topic ? ` — ${l.topic}` : ""}`}
                  >
                    <b>{l.cls}</b>
                    {l.topic && <span className="text-muted-foreground"> — {l.topic}</span>}
                  </span>
                  <span
                    className={`shrink-0 whitespace-nowrap text-xs font-semibold ${l.notHeld ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {l.notHeld
                      ? `${l.notHeld === "TA" ? "शिक्षक अनुपस्थित" : "विद्यार्थी अनुपस्थित"}`
                      : `${l.lh} LH · ${l.present}/${l.total}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">आज अहिलेसम्म डायरी भरिएको छैन।</p>
          )}
          {pendingReminders.length > 0 && (
            <div className="mt-3 border-t border-amber-200 pt-2">
              <div className="mb-1 text-xs font-bold text-amber-800">रिमाइन्डर · Reminders</div>
              <ul className="space-y-0.5 text-sm">
                {pendingReminders.map((r) => (
                  <li key={r.id} className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {r.time ? `${r.time} · ` : ""}
                      {r.title}
                    </span>
                    {r.date !== today && (
                      <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                        <Dt d={r.date} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-auto pt-2 text-xs text-muted-foreground">
            कुल डायरी रेकर्ड: <b>{data.diary.length}</b>
          </div>
        </div>
      </section>

      {hasAlerts && actSum && (
        <section className="panel mb-5 border-primary/40">
          <h2 className="mb-2 text-base font-bold">Action Notifications</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {admin && actSum.submittedPlans > 0 && (
              <Link to="/department" className="chip-on">
                स्वीकृतिको लागि पेस भएका वार्षिक योजना: {actSum.submittedPlans}
              </Link>
            )}
            {admin && actSum.pendingBudgetLines > 0 && (
              <Link to="/department" className="chip-on">
                स्वीकृतिको लागि पेस भएका बजेट शीर्षक: {actSum.pendingBudgetLines}
              </Link>
            )}
            {admin && actSum.pendingRevisions > 0 && (
              <Link to="/department" className="chip-on">
                बजेट संशोधन अनुरोध (Pending revisions): {actSum.pendingRevisions}
              </Link>
            )}
            {actSum.pendingSqcReports > 0 && (
              <Link
                to="/sqc"
                search={{ pending: "1" }}
                className="sqc-request-alert rounded-full bg-accent px-3 py-1 font-extrabold text-accent-foreground ring-2 ring-primary/30"
              >
                ⚠ SQC रिपोर्ट सम्बोधन हुन बाँकी: {actSum.pendingSqcReports}
              </Link>
            )}
            {!admin && headDepts.length > 0 && actSum.submittedPlans > 0 && (
              <Link to="/department" className="chip">
                Draft annual plans: {actSum.submittedPlans}
              </Link>
            )}
            {actSum.myAssignedActivities > 0 && (
              <Link to="/department" className="chip-on">
                My assigned department activities: {actSum.myAssignedActivities}
              </Link>
            )}
          </div>
        </section>
      )}

      <LeaveNotices
        userId={cl.userId}
        today={today}
        departments={lk.departments}
        managedDeptIds={admin ? null : headDepts}
      />

      <BsMonthCalendar
        events={mergedAnnualEvents}
        loading={calendarLoading}
        weeklyOff={weeklyOffOf(data)}
        management={
          admin ? (
            <Button asChild variant="outline" size="sm">
              <Link to="/setup">Manage in Setup</Link>
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="panel">
          <h2 className="mb-2 font-bold">Upcoming reminders & plans</h2>
          <ul className="divide-y divide-border text-sm">
            {upcomingReminders.map((u, i) => (
              <li key={i} className="flex justify-between gap-2 py-1.5">
                <span className="min-w-0 truncate">{u.t}</span>
                <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">
                  <Dt d={u.d} />
                </span>
              </li>
            ))}
            {!upcomingReminders.length && (
              <li className="text-muted-foreground">Nothing pending.</li>
            )}
          </ul>
        </section>

        <section className="panel">
          <h2 className="mb-2 font-bold">Research & other activities recorded</h2>
          <div className="flex flex-wrap gap-1.5">
            {actCounts.map(([c, n]) => (
              <span key={c} className="chip">
                {c}: <b>{n}</b>
              </span>
            ))}
            {!actCounts.length && (
              <span className="text-sm text-muted-foreground">
                None yet — add in{" "}
                <Link to="/records" className="underline">
                  Records
                </Link>
                .
              </span>
            )}
          </div>
        </section>
      </div>

      <footer className="no-print mt-10 border-t border-border pt-4 text-center text-xs font-medium text-muted-foreground">
        © 2026 Shikshak Diary. Developed by Bishnu Acharya. All rights reserved.
      </footer>
    </main>
  );
}

/** Class representatives (non-staff accounts) get the representative Home; teachers and admins get the full Home. */
function Home() {
  const c = useCloud();
  if (c.status === "ready" && c.roles.length > 0 && !isStaff(c.roles)) return <RepHome />;
  return <HomeStaff />;
}
