import { useNavigate } from "react-router-dom";
import { RefreshCw, AlertTriangle } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { useDashboardData } from "../hooks/useDashboardData";
import DashboardHeader from "../components/dashboard/DashboardHeader";
import KpiCards from "../components/dashboard/KpiCards";
import RecentDiary from "../components/dashboard/RecentDiary";
import UpcomingPlans from "../components/dashboard/UpcomingPlans";
import PendingReminders from "../components/dashboard/PendingReminders";
import { usePendingReminders } from "../hooks/usePendingReminders";
import { useCampusInfo, useTodayClasses } from "../hooks/useHomeExtras";
import { useLocalWeather, useTeacherCourseSummary, useOpenSqcCount, useActiveLeavesNotice } from "../hooks/useHomeDashboardExtras";
import { CampusCard } from "../components/dashboard/HomeWidgets";
import TeacherHomeSection from "../components/dashboard/TeacherHomeSection";
import HomeCalendarSection from "../components/dashboard/HomeCalendarSection";
import StudentHomeSection from "../components/dashboard/StudentHomeSection";

/** गृहपृष्ठ: अभिवादन र मिति, KPI कार्ड, हालैका डायरी, र आगामी योजना (UI_RULES.md अनुसार) */
export default function Dashboard() {
  const { tx } = useT();
  const { profile, can } = useAuth();
  const navigate = useNavigate();
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const isStaff = can.campusAdmin || can.deptHead;
  const isStudentOnly = can.student && !can.teacher && !isStaff;
  const data = useDashboardData(isStaff);
  const reminders = usePendingReminders();
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const campus = useCampusInfo();
  const todayClasses = useTodayClasses(userId);
  const weather = useLocalWeather();
  const courses = useTeacherCourseSummary(userId);
  const openSqcCount = useOpenSqcCount();
  const leaves = useActiveLeavesNotice();

  const hour = new Date().getHours();
  const greeting = hour >= 5 && hour < 12 ? tx("शुभ प्रभात", "Good morning") : hour >= 12 && hour < 17 ? tx("शुभ दिन", "Good afternoon") : hour >= 17 && hour < 20 ? tx("शुभ सन्ध्या", "Good evening") : tx("शुभ रात्रि", "Good night");
  const today = todayIso();
  const firstName = (profile?.full_name || profile?.email || "").split(" ")[0];

  return (
    <div className="space-y-6 sm:space-y-8">
      <CampusCard info={campus} greeting={greeting} dateBs={displayDate(today, "bs")} dateAd={displayDate(today, "ad")} hour={hour} weather={weather} />

      <DashboardHeader
        name={firstName}
        greeting={greeting}
        dateBs={displayDate(today, "bs")}
        dateAd={displayDate(today, "ad")}
        campusName={campusName}
        canDiary={can.teacher}
        canPlans={can.teacher || can.deptHead || can.campusAdmin}
        canStudents={isStaff}
        canNotes={true}
        onNotes={() => navigate("/records?tab=notes")}
        onDiary={() => navigate("/diary")}
        onPlans={() => navigate("/plans")}
        onStudents={() => navigate("/students")}
      />

      {data.error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-text">{tx("डाटा लोड गर्न सकिएन।", "Could not load data.")} <span className="helper text-rose-600">{data.error}</span></p>
          </div>
          <button type="button" onClick={() => void data.reload()} className="btn-ghost min-h-[40px] self-start sm:self-auto">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {tx("पुनः प्रयास", "Retry")}
          </button>
        </div>
      )}

      {isStudentOnly ? (
        <>
          <StudentHomeSection />
          <HomeCalendarSection />
        </>
      ) : (
        <>
      <PendingReminders items={reminders.items} loading={reminders.loading} />

      <KpiCards
        isStaff={isStaff}
        todayKind={data.todayKind}
        todayTitles={data.todayTitles}
        monthDiaryCount={data.monthDiaryCount}
        pendingApprovals={data.pendingApprovals}
        activeStudents={data.activeStudents}
        loading={data.loading}
      />

      <TeacherHomeSection
        showCoursePanel={can.teacher || courses.items.length > 0}
        courses={courses}
        todayClasses={todayClasses}
        reminders={reminders.items}
        openSqcCount={openSqcCount}
        leaves={leaves}
      />

      <HomeCalendarSection />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section className="home-box space-y-3 bg-white p-5 lg:col-span-2 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{tx("हालैका डायरी", "Recent diary entries")}</h2>
            <button type="button" onClick={() => navigate("/diary")} className="text-sm font-medium text-brand hover:underline">{tx("सबै हेर्नुहोस्", "View all")}</button>
          </div>
          <RecentDiary items={data.recentDiary} loading={data.loading} datePref={datePref} onAdd={() => navigate("/diary")} onOpen={() => navigate("/diary")} />
        </section>

        <section className="home-box space-y-3 bg-white p-5 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{tx("आगामी योजना", "Upcoming plans")}</h2>
            <button type="button" onClick={() => navigate("/plans")} className="text-sm font-medium text-brand hover:underline">{tx("सबै हेर्नुहोस्", "View all")}</button>
          </div>
          <UpcomingPlans items={data.upcomingPlans} loading={data.loading} datePref={datePref} onAdd={() => navigate("/plans")} onOpen={() => navigate("/plans")} />
        </section>
      </div>
        </>
      )}
    </div>
  );
}
