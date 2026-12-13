import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Home, NotebookPen, CalendarRange, Users, GraduationCap, ClipboardList, BarChart3, ShieldCheck,
  Settings, Building2, School, BookMarked, UserCog, CalendarDays, Layers, Menu, X, Search, LogOut,
  ChevronDown, Sun, Moon, Bell,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { prefetchRoute } from "../lib/prefetch";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { applyAppearance, readFont, readTheme, type FontSize, type Theme } from "../lib/theme";

/** v3 Shell: गाढा इन्डिगो माथिको मेनु, Title Case अंग्रेजी लेबल, सेटिङ प्यानल (थिम, फन्ट, भाषा), र मोबाइलमा drawer */

interface Item { to: string; ne: string; en: string; icon: typeof Home; show: boolean }
interface Group { key: string; ne: string; en: string; icon: typeof Home; show: boolean; children: Item[] }

/** English मेनु: प्रत्येक शब्दको पहिलो अक्षर ठूलो (Title Case) */
export const titleCase = (s: string) => s.replace(/\b([a-z])/g, (m) => m.toUpperCase());

export default function Shell() {
  const { profile, can, orgOptions, activeOrgId, setActiveOrg, signOut } = useAuth();
  const { lang, setLang, tx, pick } = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [font, setFont] = useState<FontSize>(readFont);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => { applyAppearance(theme, font); }, [theme, font]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) { setOpenGroup(null); setSettingsOpen(false); }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => { setDrawerOpen(false); setOpenGroup(null); }, [location.pathname]);

  const main: Item[] = [
    { to: "/", ne: "गृहपृष्ठ", en: "Home", icon: Home, show: true },
    { to: "/diary", ne: "दैनिक डायरी", en: "Daily diary", icon: NotebookPen, show: can.teacher },
    { to: "/plans", ne: "शिक्षण योजना", en: "Teaching plans", icon: CalendarRange, show: can.teacher || can.deptHead || can.campusAdmin },
    { to: "/students", ne: "विद्यार्थी", en: "Students", icon: Users, show: can.campusAdmin || can.deptHead },
    { to: "/records", ne: "रेकर्ड", en: "Records", icon: ClipboardList, show: can.teacher || can.deptHead || can.campusAdmin },
    { to: "/reports", ne: "प्रतिवेदन", en: "Reports", icon: BarChart3, show: can.campusAdmin || can.deptHead || can.superAdmin },
    { to: "/audit", ne: "गतिविधि अभिलेख", en: "Audit logs", icon: ShieldCheck, show: can.campusAdmin || can.deptHead },
    { to: "/calendar", ne: "वार्षिक भित्तेपात्रो", en: "Annual calendar", icon: CalendarDays, show: true },
    { to: "/account", ne: "मेरो खाता", en: "My account", icon: UserCog, show: true },
    { to: "/superadmins", ne: "सुपर एडमिन", en: "Super admins", icon: GraduationCap, show: can.superAdmin },
  ];

  const groups: Group[] = [
    {
      key: "setup", ne: "सेटअप", en: "Setup", icon: Settings, show: can.campusAdmin || can.superAdmin,
      children: [
        { to: "/orgs", ne: "क्याम्पस सूची", en: "Organizations", icon: Building2, show: can.superAdmin },
        { to: "/campus", ne: "क्याम्पस प्रोफाइल", en: "Campus profile", icon: School, show: can.campusAdmin },
        { to: "/departments", ne: "विभाग र कार्यक्रम", en: "Departments & programs", icon: Layers, show: can.campusAdmin },
        { to: "/classes", ne: "कक्षा र सेक्सन", en: "Classes & sections", icon: BookMarked, show: can.campusAdmin },
        { to: "/subjects", ne: "विषय", en: "Subjects", icon: BookMarked, show: can.campusAdmin },
        { to: "/members", ne: "सदस्य", en: "Members", icon: Users, show: can.campusAdmin },
        { to: "/years", ne: "शैक्षिक वर्ष", en: "Academic years", icon: CalendarDays, show: can.campusAdmin },
        { to: "/setup/annual-calendar", ne: "वार्षिक भित्तेपात्रो सेटिङ", en: "Annual calendar settings", icon: CalendarRange, show: can.campusAdmin },
      ],
    },
    {
      key: "department", ne: "विभाग व्यवस्थापन", en: "Department management", icon: Layers,
      show: can.campusAdmin || can.deptHead || can.teacher,
      children: [
        { to: "/department/academic-calendar", ne: "शैक्षिक कार्यतालिका", en: "Academic calendar", icon: CalendarDays, show: can.campusAdmin || can.deptHead || can.teacher },
      ],
    },
  ];

  const visibleMain = main.filter((i) => i.show);
  const visibleGroups = groups.filter((g) => g.show && g.children.some((c) => c.show));
  const label = (i: { ne: string; en: string }) => (lang === "ne" ? i.ne : titleCase(i.en));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const all = [...visibleMain, ...visibleGroups.flatMap((g) => g.children.filter((c) => c.show))];
    return all.filter((i) => i.en.toLowerCase().includes(q) || i.ne.includes(q)).slice(0, 6);
  }, [query, visibleMain, visibleGroups]);

  const campusLabel = (o: { name: string; name_en: string | null }) => pick(o.name, o.name_en);
  const today = todayIso();
  const userName = profile?.full_name || profile?.email || "";
  const initials = userName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors ${isActive ? "bg-white/15 text-white" : "text-indigo-100 hover:bg-white/10 hover:text-white"}`;

  const NavItem = ({ it }: { it: Item }) => (
    <NavLink to={it.to} end className={linkCls} onMouseEnter={() => prefetchRoute(it.to)} onFocus={() => prefetchRoute(it.to)}>
      <it.icon className="h-4 w-4" aria-hidden="true" />
      {label(it)}
    </NavLink>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* ऊपरको पट्टी */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 print:hidden">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800" onClick={() => setDrawerOpen(true)} aria-label={tx("मेनु खोल्नुहोस्", "Open menu")}>
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">S</span>
            <span className="hidden truncate text-base font-semibold sm:block">Shikshak Diary</span>
          </div>
          {orgOptions.length > 0 && (
            <select aria-label={tx("क्याम्पस", "Campus")} className="h-9 max-w-[14rem] truncate rounded-lg border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              value={activeOrgId} onChange={(e) => setActiveOrg(e.target.value)}>
              {orgOptions.map((o) => <option key={o.id} value={o.id}>{campusLabel(o)}</option>)}
            </select>
          )}
          <div className="ml-auto hidden items-center gap-2 md:flex">
            <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 num dark:bg-indigo-950 dark:text-indigo-200">{displayDate(today, "bs")}</span>
            <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 num dark:bg-slate-800 dark:text-slate-300">{displayDate(today, "ad")}</span>
          </div>
          <label className="relative hidden w-56 xl:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && filtered[0]) { navigate(filtered[0].to); setQuery(""); } }}
              placeholder={tx("मेनु खोज्नुहोस्…", "Search menu…")} className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-800" aria-label={tx("मेनु खोज्नुहोस्", "Search menu")} />
            {filtered.length > 0 && (
              <ul className="absolute left-0 right-0 top-11 z-50 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {filtered.map((i) => <li key={i.to}><button type="button" onClick={() => { navigate(i.to); setQuery(""); }} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800">{label(i)}</button></li>)}
              </ul>
            )}
          </label>
          <button type="button" className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-label={tx("सूचना", "Notifications")}>
            <Bell className="h-5 w-5" aria-hidden="true" />
          </button>
          {/* सेटिङ */}
          <div className="relative">
            <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" aria-expanded={settingsOpen} aria-label={tx("सेटिङ", "Settings")} onClick={() => setSettingsOpen((v) => !v)}>
              <Settings className="h-5 w-5" aria-hidden="true" />
            </button>
            {settingsOpen && (
              <div className="absolute right-0 top-12 z-50 w-72 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <Field label={tx("थिम", "Theme")}>
                  <Seg value={theme} onChange={(v) => setTheme(v as Theme)} options={[{ v: "light", l: tx("उज्यालो", "Light"), icon: Sun }, { v: "dark", l: tx("गाढा", "Dark"), icon: Moon }]} />
                </Field>
                <Field label={tx("अक्षरको आकार", "Font size")}>
                  <Seg value={font} onChange={(v) => setFont(v as FontSize)} options={[{ v: "sm", l: "A−" }, { v: "md", l: "A" }, { v: "lg", l: "A+" }]} />
                </Field>
                <Field label={tx("भाषा", "Language")}>
                  <Seg value={lang} onChange={(v) => setLang(v as "ne" | "en")} options={[{ v: "en", l: "English" }, { v: "ne", l: "नेपाली" }]} />
                </Field>
              </div>
            )}
          </div>
          {/* प्रयोगकर्ता */}
          <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex dark:border-slate-700">
            {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200">{initials || "U"}</span>}
            <div className="hidden min-w-0 md:block">
              <p className="max-w-[9rem] truncate text-sm font-medium leading-tight">{userName}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{can.campusAdmin ? tx("क्याम्पस प्रमुख / एडमिन", "Admin") : can.deptHead ? tx("विभाग प्रमुख", "Department head") : can.superAdmin ? tx("सुपर एडमिन", "Super admin") : tx("शिक्षक", "Teacher")}</p>
            </div>
            <button type="button" onClick={() => void signOut()} className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              <LogOut className="h-4 w-4" aria-hidden="true" />{tx("बाहिर", "Sign out")}
            </button>
          </div>
        </div>

        {/* माथिको मेनु (desktop) */}
        <nav ref={barRef} aria-label={tx("मुख्य मेनु", "Main menu")} className="hidden bg-indigo-700 lg:block dark:bg-indigo-900">
          <div className="flex items-center gap-1 overflow-x-auto px-4 py-1 no-scrollbar sm:px-6">
            {visibleMain.map((it) => <NavItem key={it.to} it={it} />)}
            {visibleGroups.map((g) => (
              <div key={g.key} className="relative">
                <button type="button" aria-expanded={openGroup === g.key} onClick={() => setOpenGroup(openGroup === g.key ? null : g.key)}
                  onMouseEnter={() => setOpenGroup(g.key)}
                  className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-indigo-100 hover:bg-white/10 hover:text-white">
                  <g.icon className="h-4 w-4" aria-hidden="true" />{label(g)}<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {openGroup === g.key && (
                  <div className="absolute left-0 top-11 z-50 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900" onMouseLeave={() => setOpenGroup(null)}>
                    {g.children.filter((c) => c.show).map((c) => (
                      <NavLink key={c.to} to={c.to} end onMouseEnter={() => prefetchRoute(c.to)} onClick={() => setOpenGroup(null)}
                        className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${isActive ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200" : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"}`}>
                        <c.icon className="h-4 w-4 text-indigo-600" aria-hidden="true" />{label(c)}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </nav>
      </header>

      {/* मोबाइल drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-slate-900/40" aria-label={tx("बन्द गर्नुहोस्", "Close")} onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-indigo-700 text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4">
              <span className="font-semibold">Shikshak Diary</span>
              <button type="button" className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10" onClick={() => setDrawerOpen(false)} aria-label={tx("बन्द गर्नुहोस्", "Close")}><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
            <nav className="flex-1 overflow-y-auto px-2 pb-6">
              {visibleMain.map((it) => (
                <NavLink key={it.to} to={it.to} end className={linkCls} onClick={() => setDrawerOpen(false)}><it.icon className="h-4 w-4" aria-hidden="true" />{label(it)}</NavLink>
              ))}
              {visibleGroups.map((g) => (
                <div key={g.key} className="mt-3">
                  <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-indigo-200">{label(g)}</p>
                  {g.children.filter((c) => c.show).map((c) => (
                    <NavLink key={c.to} to={c.to} end className={linkCls} onClick={() => setDrawerOpen(false)}><c.icon className="h-4 w-4" aria-hidden="true" />{label(c)}</NavLink>
                  ))}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      {children}
    </div>
  );
}

function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { v: string; l: string; icon?: typeof Sun }[] }) {
  return (
    <div className="grid grid-flow-col auto-cols-fr gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800" role="radiogroup">
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)}
          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-sm font-medium ${value === o.v ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-200" : "text-slate-600 dark:text-slate-300"}`}>
          {o.icon && <o.icon className="h-4 w-4" aria-hidden="true" />}{o.l}
        </button>
      ))}
    </div>
  );
}
