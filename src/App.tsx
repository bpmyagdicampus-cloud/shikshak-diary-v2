import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "./lib/auth";
import { useAuthStore } from "./lib/store";
import { useT } from "./lib/i18n";
import Shell from "./components/Shell";
import PageLoader from "./components/common/PageLoader";
import Login from "./pages/Login";
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Organizations = lazy(() => import("./pages/Organizations"));
const AcademicYears = lazy(() => import("./pages/AcademicYears"));
const SuperAdmins = lazy(() => import("./pages/SuperAdmins"));
const Departments = lazy(() => import("./pages/Departments"));
const Classes = lazy(() => import("./pages/Classes"));
const Subjects = lazy(() => import("./pages/Subjects"));
const Members = lazy(() => import("./pages/Members"));
const Account = lazy(() => import("./pages/Account"));
const Campus = lazy(() => import("./pages/Campus"));
const Students = lazy(() => import("./pages/Students"));
const Diary = lazy(() => import("./pages/Diary"));
const Plans = lazy(() => import("./pages/Plans"));
const AnnualCalendar = lazy(() => import("./pages/AnnualCalendar"));
const AcademicCalendar = lazy(() => import("./pages/AcademicCalendar"));
const AuditLogs = lazy(() => import("./pages/AuditLogs"));
const Reports = lazy(() => import("./pages/Reports"));
const TeacherReports = lazy(() => import("./pages/TeacherReports"));
const Records = lazy(() => import("./pages/Records"));
const SqcPortal = lazy(() => import("./pages/SqcPortal"));
const SqcTeacherComparison = lazy(() => import("./pages/SqcTeacherComparison"));
const DailyClassRoutine = lazy(() => import("./pages/DailyClassRoutine"));
const DepartmentQaa = lazy(() => import("./pages/DepartmentQaa"));
const Notices = lazy(() => import("./pages/Notices"));
const ResourcesHub = lazy(() => import("./pages/ResourcesHub"));
const TeacherGrowth = lazy(() => import("./pages/TeacherGrowth"));
const QrCheckIn = lazy(() => import("./pages/QrCheckIn"));

function Loading() {
  const { t } = useT();
  return <div className="flex min-h-screen items-center justify-center text-slate-500">{t("loading")}</div>;
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <Loading />;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequireRole({ ok, children }: { ok: boolean; children: ReactNode }) {
  const { t } = useT();
  if (!ok) return <div className="card text-sm text-red-700">{t("noAccess")}</div>;
  return <>{children}</>;
}

export default function App() {
  const { session, can, loading, profile } = useAuth();
  const location = useLocation();

  // Auth sync: एकपटक सुरु हुँदा Zustand store, Supabase auth परिवर्तनमा स्वतः अपडेट
  useEffect(() => useAuthStore.getState().init(), []);

  // Reset link कुनै पनि path मा आए पनि नयाँ पासवर्ड पृष्ठमा लैजाने
  useEffect(() => {
    if (window.location.hash.includes("type=recovery") && window.location.pathname !== "/reset-password") {
      window.location.replace("/reset-password" + window.location.hash);
    }
  }, []);

  if (loading) return <Loading />;

  // पासवर्ड रिसेट भएको user ले पहिले नयाँ पासवर्ड सेट गर्नुपर्छ
  if (
    session &&
    profile?.must_change_password &&
    location.pathname !== "/account" &&
    location.pathname !== "/reset-password"
  ) {
    return <Navigate to="/account" replace />;
  }

  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/login" element={session ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/qr" element={<QrCheckIn />} />
      <Route
        element={
          <RequireAuth>
            <Shell />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="account" element={<Account />} />
        <Route path="superadmins" element={<RequireRole ok={can.superAdmin}><SuperAdmins /></RequireRole>} />
        <Route path="orgs" element={<RequireRole ok={can.superAdmin}><Organizations /></RequireRole>} />
        <Route path="calendar" element={<AnnualCalendar />} />
        <Route path="notices" element={<Notices />} />
        <Route path="resources" element={<ResourcesHub />} />
        <Route path="growth/portfolio" element={<RequireRole ok={can.teacher || can.deptHead || can.campusAdmin || can.superAdmin}><TeacherGrowth /></RequireRole>} />
        <Route path="setup/annual-calendar" element={<RequireRole ok={can.campusAdmin}><AnnualCalendar /></RequireRole>} />
        <Route path="department/academic-calendar" element={<RequireRole ok={can.campusAdmin || can.deptHead || can.teacher}><AcademicCalendar /></RequireRole>} />
        <Route path="department/quality" element={<RequireRole ok={can.campusAdmin || can.deptHead || can.teacher || can.superAdmin}><DepartmentQaa /></RequireRole>} />
        <Route path="department/sqc-comparison" element={<RequireRole ok={can.campusAdmin || can.deptHead || can.superAdmin}><SqcTeacherComparison /></RequireRole>} />
        <Route path="department/routine" element={<RequireRole ok={can.student || can.teacher || can.deptHead || can.campusAdmin || can.superAdmin}><DailyClassRoutine /></RequireRole>} />
        <Route path="plans" element={<RequireRole ok={can.teacher || can.deptHead || can.campusAdmin}><Plans /></RequireRole>} />
        <Route path="diary" element={<RequireRole ok={can.teacher || can.deptHead || can.campusAdmin}><Diary /></RequireRole>} />
        <Route path="students" element={<RequireRole ok={can.campusAdmin || can.deptHead}><Students /></RequireRole>} />
        <Route path="campus" element={<RequireRole ok={can.campusAdmin}><Campus /></RequireRole>} />
        <Route path="departments" element={<RequireRole ok={can.campusAdmin}><Departments /></RequireRole>} />
        <Route path="classes" element={<RequireRole ok={can.campusAdmin || can.deptHead}><Classes /></RequireRole>} />
        <Route path="subjects" element={<RequireRole ok={can.campusAdmin || can.deptHead}><Subjects /></RequireRole>} />
        <Route path="members" element={<RequireRole ok={can.campusAdmin}><Members /></RequireRole>} />
        <Route path="years" element={<RequireRole ok={can.campusAdmin}><AcademicYears /></RequireRole>} />
        <Route path="records" element={<RequireRole ok={can.teacher || can.deptHead || can.campusAdmin}><Records /></RequireRole>} />
        <Route path="reports" element={<RequireRole ok={can.teacher || can.campusAdmin || can.deptHead || can.superAdmin}><Reports /></RequireRole>} />
        <Route path="reports/teachers" element={<RequireRole ok={can.teacher || can.campusAdmin || can.deptHead || can.superAdmin}><TeacherReports /></RequireRole>} />
        <Route path="sqc" element={<RequireRole ok={can.student || can.teacher || can.deptHead || can.campusAdmin || can.superAdmin}><SqcPortal /></RequireRole>} />
        <Route path="audit" element={<RequireRole ok={can.campusAdmin || can.deptHead}><AuditLogs /></RequireRole>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}
