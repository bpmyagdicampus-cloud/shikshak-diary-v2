import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, CalendarOff } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { formatDateByLang, toNepaliDigits } from "../../lib/dates";
import type { TodayClass } from "../../hooks/useHomeExtras";
import type { PendingReminder } from "../../hooks/usePendingReminders";
import type { CourseCompletionSummary, LeaveNoticeRow } from "../../hooks/useHomeDashboardExtras";

interface Props {
  showCoursePanel: boolean;
  courses: CourseCompletionSummary;
  todayClasses: TodayClass[];
  reminders: PendingReminder[];
  openSqcCount: number;
  leaves: LeaveNoticeRow[];
}

export default function TeacherHomeSection({
  showCoursePanel,
  courses,
  todayClasses,
  reminders,
  openSqcCount,
  leaves,
}: Props) {
  const { tx, lang } = useT();
  const navigate = useNavigate();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));
  const todayLh = Math.round(todayClasses.reduce((sum, c) => sum + (Number(c.lh) || 0), 0) * 10) / 10;

  return (
    <div className="space-y-4">
      {/* Row 1: Course completion (left) + Today's Diary & Reminders (right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {showCoursePanel && (
          <section className="home-box bg-white p-5 lg:col-span-7 dark:bg-slate-900">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {tx("कुल कोर्ष प्रगति · Course completion", "Course completion")}
              </h2>
              <p className="text-sm font-semibold text-emerald-700 num dark:text-emerald-400">
                <span className="text-xl">{courses.totalPct}%</span>{" "}
                <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                  ({courses.totalDone}/{courses.totalPlanned} LH)
                </span>
              </p>
            </div>

            {courses.loading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-20 w-full rounded-xl" />)}
              </div>
            ) : courses.items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                {tx("अहिलेसम्म कुनै कक्षा-विषय तोकिएको छैन।", "No class-subjects assigned yet.")}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {courses.items.map((item) => {
                  const barCls =
                    item.pct >= 75
                      ? "bg-emerald-500"
                      : item.pct >= 35
                        ? "bg-sky-500"
                        : "bg-amber-400";
                  return (
                    <div
                      key={item.id}
                      onClick={() => navigate("/reports")}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") navigate("/reports"); }}
                      className="cursor-pointer rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/30 dark:border-slate-700/80 dark:bg-slate-800/40 dark:hover:border-indigo-500/40"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{item.classLabel}</p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">{item.subjectLabel}</p>
                        </div>
                        <span className="shrink-0 text-sm font-bold text-indigo-800 num dark:text-indigo-300">{item.pct}%</span>
                      </div>
                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700">
                        <div className={`h-full rounded-full transition-all ${barCls}`} style={{ width: `${item.pct}%` }} />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500 num dark:text-slate-400">
                        {item.done} / {item.planned} LH · {item.classesCount} {tx("कक्षा लिइएको", "classes taken")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Right: Today's Diary & Reminders (soft warm amber card) */}
        <section
          className={`flex flex-col rounded-2xl border border-amber-200/90 bg-gradient-to-br from-amber-50/80 via-white to-amber-50/40 p-5 shadow-sm dark:border-amber-500/30 dark:from-amber-950/25 dark:via-slate-900 dark:to-slate-900 ${
            showCoursePanel ? "lg:col-span-5" : "lg:col-span-12"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {tx("आजको अध्यापन · Today's Diary", "Today's Diary")}
            </h2>
            <span className="rounded-full border border-amber-300/80 bg-amber-100/70 px-3 py-0.5 text-xs font-semibold text-amber-800 num dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-300">
              {fmtNum(todayClasses.length)} {tx("कक्षा", "classes")} · {todayLh} LH
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {todayClasses.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {tx("आज अहिलेसम्म डायरी भरिएको छैन।", "No diary entries filled today yet.")}
              </p>
            ) : (
              <ul className="divide-y divide-amber-200/60 dark:divide-slate-800">
                {todayClasses.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">{c.label}</p>
                      {c.topic && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{c.topic}</p>}
                    </div>
                    <span className="shrink-0 rounded bg-white/80 px-2 py-0.5 text-xs font-medium text-slate-700 num ring-1 ring-amber-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                      {c.lh} LH
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Reminders subsection right inside Today's Diary */}
          <div className="mt-4 border-t border-amber-200/70 pt-3 dark:border-slate-800">
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("रिमाइन्डर · Reminders", "Reminders")}
            </h3>
            {reminders.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">{tx("कुनै बाँकी रिमाइन्डर छैन।", "No pending reminders.")}</p>
            ) : (
              <ul className="space-y-1.5">
                {reminders.slice(0, 5).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-slate-800 dark:text-slate-200">
                      {r.remindTime ? <strong className="mr-1.5 text-xs num text-amber-800 dark:text-amber-300">{r.remindTime.slice(0, 5)} ·</strong> : null}
                      {r.title}
                    </span>
                    <span className="shrink-0 text-xs text-slate-500 num dark:text-slate-400">
                      {formatDateByLang(r.date, datePref, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {showCoursePanel && (
            <p className="mt-auto pt-4 text-xs text-slate-500 num dark:text-slate-400">
              {tx("कुल डायरी रेकर्ड:", "Total diary records:")} <strong className="text-slate-800 dark:text-slate-200">{fmtNum(courses.totalDiaryCount)}</strong>
            </p>
          )}
        </section>
      </div>

      {/* Row 2: Action Notifications with blinking SQC alert */}
      <section className="home-box bg-white p-4 sm:p-5 dark:bg-slate-900">
        <h2 className="mb-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">
          {tx("कार्य सूचनाहरू · Action Notifications", "Action Notifications")}
        </h2>
        {openSqcCount > 0 ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/sqc")}
              className="inline-flex animate-pulse items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-4 py-1.5 text-xs font-semibold text-rose-700 shadow-sm transition hover:bg-rose-100 dark:border-rose-500/50 dark:bg-rose-950/60 dark:text-rose-200"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {tx(`SQC रिपोर्ट सम्बोधन हुन बाँकी: ${toNepaliDigits(openSqcCount)}`, `SQC reports awaiting attention: ${openSqcCount}`)}
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx("अहिले सम्बोधन हुन बाँकी कुनै SQC अनुरोध छैन।", "No SQC requests awaiting action right now.")}
          </p>
        )}
      </section>

      {/* Row 3: Teacher Leave Notice */}
      <section className="home-box bg-white p-4 sm:p-5 dark:bg-slate-900">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
            <CalendarOff className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("शिक्षक बिदा सूचना · Teacher Leave Notice", "Teacher Leave Notice")}
          </h2>
          <button
            type="button"
            onClick={() => navigate("/records?tab=leave")}
            className="text-xs font-medium text-brand hover:underline"
          >
            {tx("बिदा थप्ने: Records → Leave", "Add leave: Records → Leave")}
          </button>
        </div>

        {leaves.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx("आज वा भविष्यका कुनै बिदा सूचना छैनन्।", "No teacher leave notices for today or upcoming dates.")}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {leaves.map((lv) => (
              <li key={lv.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{lv.teacherName}</span>
                  {lv.reason && <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">— {lv.reason}</span>}
                </div>
                <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 num ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700/50">
                  {formatDateByLang(lv.startDate, datePref, lang)}
                  {lv.endDate !== lv.startDate ? ` – ${formatDateByLang(lv.endDate, datePref, lang)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
