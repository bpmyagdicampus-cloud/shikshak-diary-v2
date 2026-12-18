/**
 * Route prefetch: मेनुमा माउस राख्दा/छुँदा त्यस पृष्ठको JS chunk पहिले नै डाउनलोड हुन्छ।
 * Dynamic import ले Vite मा छुट्टै chunk बनाउँछ; एउटै module दुई पटक import भए पनि एकै पटक लोड हुन्छ।
 */
const loaders: Record<string, () => Promise<unknown>> = {
  "/": () => import("../pages/Dashboard"),
  "/diary": () => import("../pages/Diary"),
  "/plans": () => import("../pages/Plans"),
  "/students": () => import("../pages/Students"),
  "/calendar": () => import("../pages/AnnualCalendar"),
  "/account": () => import("../pages/Account"),
  "/reports": () => import("../pages/Reports"),
  "/records": () => import("../pages/Records"),
  "/audit": () => import("../pages/AuditLogs"),
  "/members": () => import("../pages/Members"),
  "/classes": () => import("../pages/Classes"),
  "/subjects": () => import("../pages/Subjects"),
  "/departments": () => import("../pages/Departments"),
  "/campus": () => import("../pages/Campus"),
  "/years": () => import("../pages/AcademicYears"),
  "/orgs": () => import("../pages/Organizations"),
  "/superadmins": () => import("../pages/SuperAdmins"),
  "/department/academic-calendar": () => import("../pages/AcademicCalendar"),
  "/setup/annual-calendar": () => import("../pages/AnnualCalendar"),
};

const started = new Set<string>();

export function prefetchRoute(path: string): void {
  const load = loaders[path];
  if (!load || started.has(path)) return;
  started.add(path);
  void load().catch(() => started.delete(path));
}
