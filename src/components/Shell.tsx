import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useT, type Lang } from "../lib/i18n";
import { BarChart3, ClipboardList, type LucideIcon } from "lucide-react";
import { prefetchRoute } from "../lib/prefetch";

/* UI_RULES.md §3: Desktop = बायाँ sidebar (w-64 / collapse w-16); Mobile = तलको bottom bar */

interface Item { to: string; ne: string; en: string; short: string; show: boolean; icon?: LucideIcon }
interface Group { key: string; ne: string; en: string; show: boolean; children: Item[] }
interface Tab { to: string; ne: string; en: string; closable: boolean }

export default function Shell() {
  const { profile, can, orgOptions, activeOrgId, setActiveOrg, signOut } = useAuth();
  const { lang, setLang, tx, pick } = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<string[]>(["setup", "department"]);

  const main: Item[] = [
    { to: "/", ne: "गृहपृष्ठ", en: "Home", short: "H", show: true },
    { to: "/diary", ne: "दैनिक डायरी", en: "Daily diary", short: "D", show: can.teacher },
    { to: "/plans", ne: "शिक्षण योजना", en: "Teaching plans", short: "P", show: can.teacher || can.deptHead || can.campusAdmin },
    { to: "/students", ne: "विद्यार्थी", en: "Students", short: "S", show: can.campusAdmin || can.deptHead },
    { to: "/records", ne: "रेकर्ड", en: "Records", short: "E", icon: ClipboardList, show: can.teacher || can.deptHead || can.campusAdmin },
    { to: "/reports", ne: "प्रतिवेदन", en: "Reports", short: "R", icon: BarChart3, show: can.campusAdmin || can.deptHead || can.superAdmin },
    { to: "/audit", ne: "गतिविधि अभिलेख", en: "Audit logs", short: "L", show: can.campusAdmin || can.deptHead },
    { to: "/calendar", ne: "वार्षिक भित्तेपात्रो", en: "Annual calendar", short: "C", show: true },
    { to: "/account", ne: "मेरो खाता", en: "My account", short: "A", show: true },
    { to: "/superadmins", ne: "सुपर एडमिन", en: "Super admins", short: "U", show: can.superAdmin },
  ];

  const groups: Group[] = [
    {
      key: "setup", ne: "सेटअप", en: "Setup", show: can.campusAdmin || can.superAdmin,
      children: [
        { to: "/orgs", ne: "क्याम्पस सूची", en: "Organizations", short: "O", show: can.superAdmin },
        { to: "/campus", ne: "क्याम्पस प्रोफाइल", en: "Campus profile", short: "P", show: can.campusAdmin },
        { to: "/departments", ne: "विभाग र कार्यक्रम", en: "Departments & programs", short: "D", show: can.campusAdmin },
        { to: "/classes", ne: "कक्षा र सेक्सन", en: "Classes & sections", short: "K", show: can.campusAdmin },
        { to: "/subjects", ne: "विषय", en: "Subjects", short: "V", show: can.campusAdmin },
        { to: "/members", ne: "सदस्य", en: "Members", short: "M", show: can.campusAdmin },
        { to: "/years", ne: "शैक्षिक वर्ष", en: "Academic years", short: "Y", show: can.campusAdmin },
        { to: "/setup/annual-calendar", ne: "वार्षिक भित्तेपात्रो सेटिङ", en: "Annual calendar settings", short: "A", show: can.campusAdmin },
      ],
    },
    {
      key: "department", ne: "विभाग व्यवस्थापन", en: "Department management",
      show: can.campusAdmin || can.deptHead || can.teacher,
      children: [
        { to: "/department/academic-calendar", ne: "शैक्षिक कार्यतालिका", en: "Academic calendar", short: "AC", show: can.campusAdmin || can.deptHead || can.teacher },
      ],
    },
  ];

  const visibleMain = main.filter((i) => i.show);
  const visibleGroups = groups.filter((g) => g.show && g.children.some((c) => c.show));
  const allItems = [...main, ...groups.flatMap((g) => g.children)];
  const label = (i: { ne: string; en: string }) => (lang === "ne" ? i.ne : i.en);
  const currentTitle = allItems.find((i) => i.to === location.pathname);

  /* खुला पृष्ठ tab (पहिलेको सुविधा सुरक्षित) */
  const [tabs, setTabs] = useState<Tab[]>([{ to: "/", ne: "गृहपृष्ठ", en: "Home", closable: false }]);
  useEffect(() => {
    const path = location.pathname;
    const item = allItems.find((i) => i.to === path);
    if (!item) return;
    setTabs((cur) => (cur.some((t) => t.to === path) ? cur : [...cur, { to: item.to, ne: item.ne, en: item.en, closable: item.to !== "/" }]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  const closeTab = (to: string) => {
    const remaining = tabs.filter((t) => t.to !== to);
    setTabs(remaining);
    if (location.pathname === to) navigate(remaining[remaining.length - 1]?.to ?? "/");
  };

  const toggleGroup = (key: string) =>
    setOpenGroups((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));

  const switcher = orgOptions.length > 1 ? (
    <select
      className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-ring/20"
      value={activeOrgId}
      onChange={(e) => setActiveOrg(e.target.value)}
      aria-label={tx("क्याम्पस", "Campus")}
    >
      {orgOptions.map((o) => <option key={o.id} value={o.id}>{pick(o.name, o.name_en)}</option>)}
    </select>
  ) : null;

  const langToggle = (
    <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
      <button type="button" onClick={() => setLang("ne" as Lang)} className={`rounded-md px-2.5 py-1.5 ${lang === "ne" ? "bg-brand text-white" : "text-slate-600"}`}>नेपाली</button>
      <button type="button" onClick={() => setLang("en" as Lang)} className={`rounded-md px-2.5 py-1.5 ${lang === "en" ? "bg-brand text-white" : "text-slate-600"}`}>EN</button>
    </div>
  );

  const avatar = (size: string) => (
    <div className={`${size} shrink-0 overflow-hidden rounded-full border border-slate-200 bg-brand-soft`}>
      {profile?.avatar_url ? (
        <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs font-semibold text-brand">
          {(profile?.full_name || profile?.email || "?").slice(0, 1).toUpperCase()}
        </div>
      )}
    </div>
  );

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[40px] items-center gap-3 rounded-lg px-3 text-sm transition-colors ${
      isActive ? "bg-indigo-50 font-medium text-indigo-700" : "text-slate-700 hover:bg-slate-100"
    } ${collapsed ? "justify-center px-0" : ""}`;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ===== Desktop sidebar (lg+) ===== */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-200 lg:flex ${
          collapsed ? "w-16" : "w-64"
        }`}
      >
        <div className={`flex h-14 items-center gap-2 border-b border-slate-200 px-4 ${collapsed ? "justify-center px-0" : ""}`}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">{tx("श", "S")}</div>
          {!collapsed && <span className="truncate text-sm font-semibold text-slate-900">{tx("शिक्षक डायरी", "Shikshak Diary")}</span>}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-3">
          {visibleMain.map((i) => (
            <NavLink key={i.to} to={i.to} end className={linkCls} title={label(i)} onMouseEnter={() => prefetchRoute(i.to)} onFocus={() => prefetchRoute(i.to)}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">{i.icon ? <i.icon className="h-4 w-4" aria-hidden="true" /> : i.short}</span>
              {!collapsed && <span className="truncate">{label(i)}</span>}
            </NavLink>
          ))}

          {visibleGroups.map((g) => {
            const open = openGroups.includes(g.key);
            return (
              <div key={g.key} className="pt-3">
                {!collapsed ? (
                  <button type="button" onClick={() => toggleGroup(g.key)} className="menu-label flex min-h-[32px] w-full items-center justify-between py-1 hover:text-slate-700">
                    <span>{label(g)}</span>
                    <span aria-hidden="true">{open ? "−" : "+"}</span>
                  </button>
                ) : (
                  <div className="my-2 h-px bg-slate-200" />
                )}
                {(open || collapsed) &&
                  g.children.filter((c) => c.show).map((c) => (
                    <NavLink key={c.to} to={c.to} end className={linkCls} title={label(c)} onMouseEnter={() => prefetchRoute(c.to)} onFocus={() => prefetchRoute(c.to)}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-semibold text-slate-600">{c.short}</span>
                      {!collapsed && <span className="truncate">{label(c)}</span>}
                    </NavLink>
                  ))}
              </div>
            );
          })}
        </nav>

        {/* collapse बटन (w-16 मोड) */}
        <div className="border-t border-slate-200 p-2">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100"
            aria-label={collapsed ? tx("sidebar खोल्नुहोस्", "Expand sidebar") : tx("sidebar सानो गर्नुहोस्", "Collapse sidebar")}
          >
            <span aria-hidden="true">{collapsed ? "»" : "«"}</span>
            {!collapsed && <span>{tx("सानो गर्नुहोस्", "Collapse")}</span>}
          </button>
        </div>
      </aside>

      {/* ===== मुख्य क्षेत्र (desktop मा sidebar को चौडाइ अनुसार offset) ===== */}
      <div className={`flex min-h-screen flex-col transition-[padding] duration-200 ${collapsed ? "lg:pl-16" : "lg:pl-64"}`}>
        {/* Header (desktop + mobile) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900 lg:text-base">
              {currentTitle ? label(currentTitle) : tx("शिक्षक डायरी", "Shikshak Diary")}
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            {switcher}
            <div className="hidden sm:block">{langToggle}</div>
            <div className="flex items-center gap-2">
              {avatar("h-8 w-8")}
              <span className="hidden max-w-[10rem] truncate text-sm text-slate-700 md:inline">{profile?.full_name || profile?.email}</span>
            </div>
            <button type="button" onClick={() => void signOut()} className="btn-ghost hidden min-h-[36px] px-3 text-sm md:inline-flex">
              {tx("बाहिर निस्कनुहोस्", "Sign out")}
            </button>
          </div>
        </header>

        {/* Tabs (खुला पृष्ठ) */}
        <div className="flex items-end gap-1 overflow-x-auto no-scrollbar whitespace-nowrap border-b border-slate-200 bg-white px-3 pt-2">
          {tabs.map((t) => {
            const active = location.pathname === t.to;
            return (
              <div
                key={t.to}
                className={`flex shrink-0 items-center gap-2 rounded-t-lg border border-b-0 px-3 py-1.5 text-sm ${
                  active ? "border-slate-200 bg-white font-medium text-indigo-700" : "border-transparent bg-slate-100 text-slate-600 hover:bg-slate-50"
                }`}
              >
                <button type="button" onClick={() => navigate(t.to)} className="whitespace-nowrap">{lang === "ne" ? t.ne : t.en}</button>
                {t.closable && (
                  <button type="button" aria-label={tx("बन्द गर्नुहोस्", "Close")} onClick={() => closeTab(t.to)} className="rounded px-1 text-slate-500 hover:bg-slate-200 hover:text-rose-600">×</button>
                )}
              </div>
            );
          })}
        </div>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-20 pt-6 sm:px-6 md:pb-6 lg:px-8">
          <Outlet />
        </main>
      </div>

      {/* ===== Mobile bottom navigation (< md) ===== */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-stretch border-t border-slate-200 bg-white md:hidden">
        {visibleMain.slice(0, 4).map((i) => (
          <NavLink key={i.to} to={i.to} end onTouchStart={() => prefetchRoute(i.to)} className={({ isActive }) => `flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? "text-indigo-700" : "text-slate-500"}`}>
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold">{i.icon ? <i.icon className="h-4 w-4" aria-hidden="true" /> : i.short}</span>
            <span className="max-w-full truncate px-1">{label(i)}</span>
          </NavLink>
        ))}
        <button type="button" onClick={() => setMoreOpen(true)} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-slate-500">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold">⋯</span>
          <span>{tx("मेनु", "Menu")}</span>
        </button>
      </nav>

      {/* Mobile "More" sheet: सबै मेनु */}
      {moreOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label={tx("बन्द गर्नुहोस्", "Close")} className="absolute inset-0 bg-slate-900/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {avatar("h-9 w-9")}
                <div className="text-sm font-medium text-slate-900">{profile?.full_name || profile?.email}</div>
              </div>
              {langToggle}
            </div>
            <div className="space-y-1">
              {[...visibleMain, ...visibleGroups.flatMap((g) => g.children.filter((c) => c.show))].map((i) => (
                <button
                  key={i.to}
                  type="button"
                  onClick={() => { setMoreOpen(false); navigate(i.to); }}
                  onTouchStart={() => prefetchRoute(i.to)}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-slate-700 hover:bg-slate-100"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-xs font-semibold">{i.icon ? <i.icon className="h-4 w-4" aria-hidden="true" /> : i.short}</span>
                  {label(i)}
                </button>
              ))}
            </div>
            <div className="mt-4 border-t border-slate-200 pt-4 space-y-2">
              {orgOptions.length > 1 && <div>{switcher}</div>}
              <button type="button" onClick={() => void signOut()} className="btn-ghost w-full">{tx("बाहिर निस्कनुहोस्", "Sign out")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
