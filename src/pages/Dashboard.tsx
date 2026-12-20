import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  RefreshCw,
  AlertTriangle,
  Pencil,
  Check,
  RotateCcw,
  GripVertical,
  ArrowUp,
  ArrowDown,
  X,
  Plus,
  Info,
  LayoutGrid,
} from "lucide-react";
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

type WidgetId = "reminders" | "kpis" | "teacher_overview" | "calendar" | "diary_and_plans" | "student_overview";

interface SavedLayout {
  order: WidgetId[];
  hidden: WidgetId[];
}

const STAFF_DEFAULT: WidgetId[] = ["reminders", "kpis", "teacher_overview", "calendar", "diary_and_plans"];
const STUDENT_DEFAULT: WidgetId[] = ["student_overview", "calendar"];

function loadLayout(storageKey: string, defaults: WidgetId[]): SavedLayout {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return { order: [...defaults], hidden: [] };
    const parsed = JSON.parse(raw) as Partial<SavedLayout>;
    const validSet = new Set(defaults);
    const savedOrder = (parsed.order ?? []).filter((id): id is WidgetId => validSet.has(id));
    const savedHidden = (parsed.hidden ?? []).filter((id): id is WidgetId => validSet.has(id));
    // Include any new default widgets not present in saved order/hidden
    const known = new Set([...savedOrder, ...savedHidden]);
    const missing = defaults.filter((id) => !known.has(id));
    return { order: [...savedOrder, ...missing], hidden: savedHidden };
  } catch {
    return { order: [...defaults], hidden: [] };
  }
}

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

  const defaults = useMemo(() => (isStudentOnly ? STUDENT_DEFAULT : STAFF_DEFAULT), [isStudentOnly]);
  const storageKey = `sd_home_layout:${userId ?? "anon"}:${isStudentOnly ? "student" : "staff"}`;

  const [editMode, setEditMode] = useState(false);
  const [layout, setLayout] = useState<SavedLayout>(() => loadLayout(storageKey, defaults));
  const [addPick, setAddPick] = useState<string>("");
  const [dragId, setDragId] = useState<WidgetId | null>(null);

  useEffect(() => {
    setLayout(loadLayout(storageKey, defaults));
  }, [storageKey, defaults]);

  const updateLayout = (next: SavedLayout) => {
    setLayout(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  };

  const resetDefault = () => {
    updateLayout({ order: [...defaults], hidden: [] });
    setAddPick("");
  };

  const hideWidget = (id: WidgetId) => {
    updateLayout({
      order: layout.order.filter((x) => x !== id),
      hidden: layout.hidden.includes(id) ? layout.hidden : [...layout.hidden, id],
    });
  };

  const addWidget = () => {
    if (!addPick) return;
    const id = addPick as WidgetId;
    if (layout.order.includes(id)) return;
    updateLayout({
      order: [...layout.order, id],
      hidden: layout.hidden.filter((x) => x !== id),
    });
    setAddPick("");
  };

  const moveWidget = (id: WidgetId, dir: -1 | 1) => {
    const idx = layout.order.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= layout.order.length) return;
    const next = [...layout.order];
    [next[idx], next[target]] = [next[target], next[idx]];
    updateLayout({ ...layout, order: next });
  };

  const handleDropOn = (targetId: WidgetId) => {
    if (!dragId || dragId === targetId) return;
    const next = layout.order.filter((x) => x !== dragId);
    const targetIdx = next.indexOf(targetId);
    if (targetIdx < 0) return;
    next.splice(targetIdx, 0, dragId);
    updateLayout({ ...layout, order: next });
    setDragId(null);
  };

  const widgetLabels: Record<WidgetId, string> = {
    reminders: tx("रिमाइन्डर र सूचनाहरू", "Reminders & Alerts"),
    kpis: tx("मुख्य तथ्याङ्क (KPI)", "Key Metrics (KPI)"),
    teacher_overview: tx("कोर्ष प्रगति र आजका कक्षा", "Course Progress & Today's Classes"),
    calendar: tx("वार्षिक क्यालेन्डर", "Annual Calendar"),
    diary_and_plans: tx("हालैका डायरी र आगामी योजना", "Recent Diary & Upcoming Plans"),
    student_overview: tx("विद्यार्थी सारांश", "Student Overview"),
  };

  const hour = new Date().getHours();
  const greeting = hour >= 5 && hour < 12 ? tx("शुभ प्रभात", "Good morning") : hour >= 12 && hour < 17 ? tx("शुभ दिन", "Good afternoon") : hour >= 17 && hour < 20 ? tx("शुभ सन्ध्या", "Good evening") : tx("शुभ रात्रि", "Good night");
  const today = todayIso();
  const fullUserName = profile?.full_name || profile?.email || "";
  const firstName = fullUserName.split(" ")[0];

  const renderWidget = (id: WidgetId): ReactNode => {
    switch (id) {
      case "reminders":
        return <PendingReminders items={reminders.items} loading={reminders.loading} />;
      case "kpis":
        return (
          <KpiCards
            isStaff={isStaff}
            todayKind={data.todayKind}
            todayTitles={data.todayTitles}
            monthDiaryCount={data.monthDiaryCount}
            pendingApprovals={data.pendingApprovals}
            activeStudents={data.activeStudents}
            loading={data.loading}
          />
        );
      case "teacher_overview":
        return (
          <TeacherHomeSection
            showCoursePanel={can.teacher || courses.items.length > 0}
            courses={courses}
            todayClasses={todayClasses}
            reminders={reminders.items}
            openSqcCount={openSqcCount}
            leaves={leaves}
          />
        );
      case "calendar":
        return <HomeCalendarSection />;
      case "diary_and_plans":
        return (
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
        );
      case "student_overview":
        return <StudentHomeSection />;
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <CampusCard
        info={campus}
        userName={fullUserName}
        greeting={greeting}
        dateBs={displayDate(today, "bs")}
        dateAd={displayDate(today, "ad")}
        hour={hour}
        weather={weather}
      />

      {/* Action bar + compact right-side Edit Dashboard icon */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <LayoutGrid className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span>{tx("मेरो ड्यासबोर्ड", "MY DASHBOARD")}</span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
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

          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            title={tx("होम ड्यासबोर्ड सम्पादन गर्नुहोस्", "Edit home dashboard")}
            aria-label={tx("होम ड्यासबोर्ड सम्पादन गर्नुहोस्", "Edit home dashboard")}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border shadow-sm transition-colors ${
              editMode
                ? "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700"
                : "border-indigo-200/80 bg-white text-slate-600 hover:border-indigo-400 hover:bg-indigo-50/50 hover:text-indigo-700 dark:border-indigo-500/30 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
            }`}
          >
            {editMode ? <Check className="h-4 w-4" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Edit Mode Banner & Controls */}
      {editMode && (
        <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-sm dark:border-indigo-500/40 dark:bg-indigo-950/30">
          <div className="flex items-start gap-2.5 text-sm text-indigo-900 dark:text-indigo-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <p>
              {tx("तपाईं होम ड्यासबोर्ड सम्पादन गर्दै हुनुहुन्छ। बक्सहरू तल-माथि सार्न तान्नुहोस् वा तीर प्रयोग गर्नुहोस्, हटाउन × थिच्नुहोस्, र सकिएपछि सकियो थिच्नुहोस्।", "You're editing the dashboard. Drag or use arrows to reorder boxes, click × to hide, or click Default to restore all.")}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="field h-9 w-56 text-sm"
                value={addPick}
                onChange={(e) => setAddPick(e.target.value)}
                disabled={layout.hidden.length === 0}
              >
                <option value="">
                  {layout.hidden.length === 0
                    ? tx("सबै विजेट देखाइएको छ", "All widgets are visible")
                    : tx("-- विजेट छान्नुहोस् --", "-- Select a widget --")}
                </option>
                {layout.hidden.map((id) => (
                  <option key={id} value={id}>{widgetLabels[id]}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={addWidget}
                disabled={!addPick}
                className="btn h-9 inline-flex items-center gap-1 px-3 text-sm disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {tx("थप्नुहोस्", "Add")}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetDefault}
                className="btn-ghost h-9 inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 text-sm dark:border-slate-600 dark:bg-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("बाइ डिफल्ट", "Default")}
              </button>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="btn h-9 inline-flex items-center gap-1.5 px-3.5 text-sm"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {tx("सकियो", "Done")}
              </button>
            </div>
          </div>
        </div>
      )}

      {data.error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/40 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-text">{tx("डाटा लोड गर्न सकिएन।", "Could not load data.")} <span className="helper text-rose-600 dark:text-rose-400">{data.error}</span></p>
          </div>
          <button type="button" onClick={() => void data.reload()} className="btn-ghost min-h-[40px] self-start sm:self-auto">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {tx("पुनः प्रयास", "Retry")}
          </button>
        </div>
      )}

      {/* Ordered, customizable dashboard widgets */}
      <div className="space-y-6 sm:space-y-8">
        {layout.order.map((id, idx) => {
          const content = renderWidget(id);
          if (!editMode) {
            return <div key={id}>{content}</div>;
          }
          return (
            <div
              key={id}
              draggable
              onDragStart={() => setDragId(id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOn(id)}
              onDragEnd={() => setDragId(null)}
              className={`rounded-2xl border-2 border-dashed p-2.5 transition-all ${
                dragId === id
                  ? "border-indigo-500 bg-indigo-50/40 opacity-70 dark:bg-indigo-950/30"
                  : "border-indigo-300/80 bg-slate-50/50 dark:border-indigo-500/40 dark:bg-slate-900/40"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <GripVertical className="h-4 w-4 cursor-grab text-slate-400" aria-hidden="true" />
                  <span>{widgetLabels[id]}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveWidget(id, -1)}
                    disabled={idx === 0}
                    title={tx("माथि सार्नुहोस्", "Move up")}
                    className="rounded-md p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWidget(id, 1)}
                    disabled={idx === layout.order.length - 1}
                    title={tx("तल सार्नुहोस्", "Move down")}
                    className="rounded-md p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => hideWidget(id)}
                    title={tx("लुकाउनुहोस्", "Hide widget")}
                    className="rounded-md p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {content}
            </div>
          );
        })}

        {editMode && layout.order.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {tx("सबै बक्स लुकाइएका छन्। माथिको \"बाइ डिफल्ट\" वा \"थप्नुहोस्\" बाट पुनः देखाउनुहोस्।", "All widgets are hidden. Use \"Default\" or \"Add\" above to restore them.")}
          </div>
        )}
      </div>
    </div>
  );
}
