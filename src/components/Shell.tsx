import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate, useOutlet } from "react-router-dom";
import {
  Home, NotebookPen, CalendarRange, Users, GraduationCap, ClipboardList, BarChart3, ShieldCheck,
  Settings, Building2, School, BookMarked, CalendarDays, Layers, Menu, X, Search,
  ChevronDown, ChevronRight, Sun, Moon, Bell, FileText, StickyNote, Eye, CheckSquare, Activity, LogOut, User, KeyRound, UserPlus, BookOpen, ArrowUpRight, Award, Hash, ListChecks,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import { prefetchRoute } from "../lib/prefetch";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { applyAppearance, readFont, readTheme, type FontSize, type Theme } from "../lib/theme";
import ProfileMenu from "./profile/ProfileMenu";
import GlobalNoticePopup from "./common/NoticePopupModal";
import NotificationBell from "./common/NotificationBell";
import OfflineSyncBadge from "./common/OfflineSyncBadge";
import { FormSlotContext } from "../lib/formSlot";
import FloatingDiaryButton from "./common/FloatingDiaryButton";
import MobileBottomNav from "./mobile/MobileBottomNav";
import { clearAllDrafts } from "../hooks/useDraft";

/**
 * v3 Shell:
 * - माथिको मेनु; हरेक मेनुका सबमेनु तल "झुण्डिने" (dropdown) रूपमा, तेर्सो पङ्क्तिमा होइन।
 * - Tab कार्यक्षेत्र: खोलिएका पृष्ठ tab मा रहन्छन्; अर्को मेनुमा गएर फर्कँदा पृष्ठ ठ्याक्कै पहिलेकै अवस्थामा।
 *   (फारम, खुला मोडल, स्क्रोल सबै जस्ताको तस्तै; Save गरेपछि मात्र database मा जान्छ।)
 */

type IconType = typeof Home;
interface Leaf { to: string; ne: string; en: string; icon: IconType; show: boolean; children?: Leaf[] }
interface MenuItem { key: string; ne: string; en: string; icon: IconType; show: boolean; to?: string; children?: Leaf[] }

/** English मेनु: प्रत्येक शब्दको पहिलो अक्षर ठूलो (Title Case) */
export const titleCase = (s: string) => s.replace(/(^|\s)([a-z])/g, (_, p1, p2) => `${p1}${p2.toUpperCase()}`);

const MAX_TABS = 12;
const pathOf = (to: string) => to.split("?")[0];

export default function Shell() {
  const { profile, can, signOut, orgOptions, activeOrgId, setActiveOrg } = useAuth();
  const { lang, setLang, tx, pick } = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();

  const [theme, setTheme] = useState<Theme>(readTheme);
  const [font, setFont] = useState<FontSize>(readFont);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => { applyAppearance(theme, font); }, [theme, font]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) { setOpenMenu(null); setSettingsOpen(false); }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const canApprove = can.campusAdmin || can.deptHead;

  const menus: MenuItem[] = [
    { key: "home", ne: "गृहपृष्ठ", en: "Home", icon: Home, show: true, to: "/" },
    {
      key: "teaching", ne: "पठनपाठन", en: "Teaching", icon: NotebookPen, show: can.teacher || can.deptHead || can.campusAdmin,
      children: [
        { to: "/diary", ne: "दैनिक डायरी", en: "Daily diary", icon: NotebookPen, show: can.teacher || can.deptHead || can.campusAdmin },
        { to: "/plans?tab=units", ne: "वार्षिक / एकाइ योजना", en: "Annual / unit plan", icon: FileText, show: true },
        { to: "/plans?tab=lessons", ne: "दैनिक पाठ योजना", en: "Daily lesson plans", icon: NotebookPen, show: true },
        { to: "/plans?tab=blended", ne: "ब्लेन्डेड पाठ योजना", en: "Blended lesson plans", icon: Layers, show: true },
        { to: "/plans?tab=approve", ne: "पाठ योजना स्वीकृति", en: "Plan approvals", icon: CheckSquare, show: canApprove },
        { to: "/department/routine", ne: "दैनिक कक्षा तालिका (रूटिन)", en: "Daily class routine", icon: CalendarRange, show: true },
      ],
    },
    { key: "resources", ne: "पाठ्यसामग्री", en: "Resources", icon: BookMarked, show: true, to: "/resources" },
    {
      key: "students", ne: "विद्यार्थी र SQC", en: "Students & SQC", icon: Users, show: can.student || can.teacher || can.deptHead || can.campusAdmin || can.superAdmin,
      children: [
        { to: "/students?tab=add", ne: "नयाँ विद्यार्थी थप्नुहोस्", en: "Add student", icon: UserPlus, show: can.campusAdmin || can.deptHead },
        { to: "/students?tab=list", ne: "विद्यार्थी खोज / सूची", en: "Search / list students", icon: Search, show: can.campusAdmin || can.deptHead },
        {
          to: "/students?tab=subjects", ne: "विद्यार्थीलाई असाइन", en: "Assign to students", icon: ListChecks, show: can.campusAdmin || can.deptHead,
          children: [
            { to: "/students?tab=assign-roll", ne: "सेक्सन / रोल नं असाइन", en: "Assign section / roll number", icon: Hash, show: can.campusAdmin || can.deptHead },
            { to: "/students?tab=subjects", ne: "Major / वैकल्पिक विषय असाइन", en: "Assign major / optional subject", icon: BookOpen, show: can.campusAdmin || can.deptHead },
            { to: "/students?tab=assign-reg", ne: "रजिस्ट्रेसन / सिम्बोल नं असाइन", en: "Assign registration / symbol no", icon: Award, show: can.campusAdmin || can.deptHead },
          ],
        },
        { to: "/students?tab=upgrade", ne: "कक्षा Upgrade", en: "Upgrade class", icon: ArrowUpRight, show: can.campusAdmin || can.deptHead },
        { to: "/students?tab=evaluation", ne: "मूल्याङ्कन योजना", en: "Evaluation scheme", icon: Award, show: can.teacher || can.deptHead || can.campusAdmin },
        { to: "/students?tab=report", ne: "विद्यार्थी रिपोर्ट", en: "Student report", icon: BarChart3, show: can.teacher || can.deptHead || can.campusAdmin },
        { to: "/records?tab=assessment", ne: "विद्यार्थी मूल्याङ्कन", en: "Student assessment", icon: ClipboardList, show: can.teacher || can.deptHead || can.campusAdmin },
        { to: "/sqc", ne: "SQC गुणस्तर नियन्त्रण", en: "SQC quality control", icon: CheckSquare, show: true },
      ],
    },
    {
      key: "growth", ne: "शिक्षक विकास", en: "Teacher growth", icon: Activity, show: can.teacher || can.deptHead || can.campusAdmin,
      children: [
        {
          to: "/growth/portfolio?tab=cpd", ne: "प्राज्ञिक विकास (CPD) र मूल्याङ्कन", en: "CPD & teacher evaluation", icon: GraduationCap, show: true,
          children: [
            { to: "/growth/portfolio?tab=cpd", ne: "तालिम, रिसर्च र प्रकाशन", en: "CPD & publications", icon: Award, show: true },
            { to: "/growth/portfolio?tab=self-eval", ne: "वार्षिक स्व-मूल्याङ्कन", en: "Annual self evaluation", icon: ClipboardList, show: true },
            { to: "/growth/portfolio?tab=eval-360", ne: "३६०° मूल्याङ्कन", en: "360° evaluation", icon: BarChart3, show: true },
          ],
        },
        { to: "/records?tab=research", ne: "अनुसन्धान र क्रियाकलाप", en: "Research & activities", icon: Activity, show: true },
        { to: "/records?tab=peer", ne: "सहकर्मी अवलोकन", en: "Peer observation", icon: Eye, show: true },
        { to: "/records?tab=notes", ne: "नोट र रिमाइन्डर", en: "Notes & reminders", icon: StickyNote, show: true },
      ],
    },
    {
      key: "department", ne: "विभाग र प्रशासन", en: "Department & admin", icon: Layers, show: can.campusAdmin || can.deptHead || can.teacher,
      children: [
        { to: "/department/academic-calendar", ne: "शैक्षिक कार्यतालिका", en: "Academic calendar", icon: CalendarDays, show: true },
        { to: "/records?tab=leave", ne: "बिदा व्यवस्थापन", en: "Leave requests", icon: CalendarDays, show: true },
        {
          to: "/department/quality?tab=admin", ne: "विभागीय प्रशासन तथा गुणस्तर", en: "Department admin & quality", icon: ShieldCheck, show: true,
          children: [
            { to: "/department/quality?tab=admin", ne: "प्रशासन तथा गुणस्तर", en: "Admin", icon: ShieldCheck, show: true },
            { to: "/department/quality?tab=budget", ne: "बजेट र खर्च", en: "Budget", icon: ClipboardList, show: true },
            { to: "/department/quality?tab=supervision", ne: "सुपरिवेक्षण र समीक्षा", en: "Supervision", icon: Eye, show: true },
          ],
        },
      ],
    },
    {
      key: "reports", ne: "प्रतिवेदन", en: "Reports", icon: BarChart3, show: can.teacher || can.campusAdmin || can.deptHead || can.superAdmin,
      children: [
        { to: "/reports", ne: "मासिक कार्यसम्पादन प्रतिवेदन", en: "Monthly performance report", icon: BarChart3, show: true },
        { to: "/reports/teachers", ne: "शिक्षक प्रतिवेदन", en: "Teacher's reports", icon: Users, show: true },
        { to: "/department/sqc-comparison", ne: "SQC बनाम डायरी तुलना", en: "SQC vs teacher diary", icon: BarChart3, show: can.campusAdmin || can.deptHead || can.superAdmin },
      ],
    },
    { key: "notices", ne: "सूचना बोर्ड", en: "Notices", icon: Bell, show: true, to: "/notices" },
    {
      key: "setup", ne: "सेटअप र प्रणाली", en: "Setup & system", icon: Settings, show: can.campusAdmin || can.superAdmin || canApprove,
      children: [
        { to: "/orgs", ne: "क्याम्पस सूची", en: "Organizations", icon: Building2, show: can.superAdmin },
        { to: "/superadmins", ne: "सुपर एडमिन", en: "Super admins", icon: GraduationCap, show: can.superAdmin },
        { to: "/campus", ne: "क्याम्पस प्रोफाइल", en: "Campus profile", icon: School, show: can.campusAdmin },
        { to: "/departments", ne: "विभाग र कार्यक्रम", en: "Departments & programs", icon: Layers, show: can.campusAdmin },
        { to: "/classes", ne: "कक्षा र सेक्सन", en: "Classes & sections", icon: BookMarked, show: can.campusAdmin || can.deptHead },
        { to: "/subjects", ne: "विषय", en: "Subjects", icon: BookMarked, show: can.campusAdmin || can.deptHead },
        { to: "/members", ne: "सदस्य र अनुमति", en: "Members & permissions", icon: Users, show: can.campusAdmin },
        { to: "/years", ne: "शैक्षिक वर्ष", en: "Academic years", icon: CalendarDays, show: can.campusAdmin },
        { to: "/setup/annual-calendar", ne: "वार्षिक भित्तेपात्रो सेटिङ", en: "Annual calendar settings", icon: CalendarRange, show: can.campusAdmin },
        { to: "/audit", ne: "गतिविधि अभिलेख", en: "Audit logs", icon: ShieldCheck, show: canApprove },
      ],
    },
  ];

  const visible = menus.filter((m) => m.show && (m.to || (m.children ?? []).some((c) => c.show)));
  const label = (i: { ne: string; en: string }) => (lang === "ne" ? i.ne : titleCase(i.en));
  const allLeaves: Leaf[] = visible.flatMap((m) =>
    m.to
      ? [{ to: m.to, ne: m.ne, en: m.en, icon: m.icon, show: true }]
      : (m.children ?? []).filter((c) => c.show).flatMap((c) => (c.children ? [c, ...c.children.filter((g) => g.show)] : [c])),
  );

  const leafFor = (key: string): Leaf | undefined =>
    allLeaves.find((l) => l.to === key) ?? allLeaves.find((l) => pathOf(l.to) === pathOf(key));

  const titleFor = (key: string): string => {
    const exact = leafFor(key);
    return exact ? label(exact) : key;
  };

  const currentKey = location.pathname + location.search;
  const isLeafActive = (to: string) => (to.includes("?") ? currentKey === to : location.pathname === to);

  /* ---- Tab कार्यक्षेत्र: पृष्ठ mount रहिरहन्छ (hidden), त्यसैले अवस्था हराउँदैन ---- */
  const cache = useRef(new Map<string, ReactNode>());
  const [order, setOrder] = useState<string[]>(["/"]);
  if (!cache.current.has(currentKey)) cache.current.set(currentKey, outlet);
  const tabs = order.includes(currentKey) ? order : [...order, currentKey];

  useEffect(() => {
    setOrder((o) => {
      let next = o.includes(currentKey) ? o : [...o, currentKey];
      while (next.length > MAX_TABS) {
        const drop = next.find((k) => k !== currentKey && k !== "/");
        if (!drop) break;
        cache.current.delete(drop);
        next = next.filter((k) => k !== drop);
      }
      return next;
    });
    setDrawerOpen(false);
    setOpenMenu(null);
  }, [currentKey]);

  // क्याम्पस बदलिँदा पुराना tab (अर्को क्याम्पसको डाटा) हटाउने
  const firstOrg = useRef(activeOrgId);
  useEffect(() => {
    if (firstOrg.current === activeOrgId) return;
    firstOrg.current = activeOrgId;
    cache.current.forEach((_, k) => { if (k !== currentKey) cache.current.delete(k); });
    setOrder([currentKey]);
  }, [activeOrgId, currentKey]);

  const closeTab = (key: string) => {
    if (key === "/") return;
    const idx = tabs.indexOf(key);
    const next = tabs.filter((k) => k !== key);
    cache.current.delete(key);
    setOrder(next);
    if (key === currentKey) navigate(next[Math.max(0, idx - 1)] ?? "/");
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allLeaves.filter((i) => i.en.toLowerCase().includes(q) || i.ne.includes(q)).slice(0, 6);
  }, [query, allLeaves]);

  const campusLabel = (o: { name: string; name_en: string | null }) => pick(o.name, o.name_en);
  const today = todayIso();
  const userFullName = profile?.full_name || profile?.email || "";
  const userInitials = userFullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "U";
  const roleLabel = can.superAdmin
    ? tx("सुपर एडमिन", "Super Admin")
    : can.campusAdmin
      ? tx("क्याम्पस एडमिन", "Campus Admin")
      : can.deptHead
        ? tx("विभागीय प्रमुख", "Head of Department")
        : can.teacher
          ? tx("शिक्षक", "Teacher")
          : tx("विद्यार्थी", "Student");
  const activeCampusObj = orgOptions.find((o) => o.id === activeOrgId);
  const activeCampusName = activeCampusObj ? campusLabel(activeCampusObj) : "";

  const topCls = (active: boolean) =>
    `inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13.5px] xl:px-3 xl:text-[14px] font-semibold transition-colors ${active ? "bg-white/15 text-white ring-1 ring-white/25" : "text-indigo-100 hover:bg-white/10 hover:text-white"}`;
  const menuActive = (m: MenuItem) => (m.to ? isLeafActive(m.to) : (m.children ?? []).some((c) => pathOf(c.to) === location.pathname));

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header ref={headerRef} className="app-header sticky top-0 z-40 w-full border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 print:hidden">
        <div className="flex h-14 w-full items-center gap-1.5 px-2.5 sm:h-16 sm:gap-3 sm:px-6">
          <button type="button" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800" onClick={() => setDrawerOpen(true)} aria-label={tx("मेनु खोल्नुहोस्", "Open menu")}>
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className={`min-w-0 shrink-0 items-center gap-2 ${orgOptions.length > 0 ? "hidden sm:flex" : "flex"}`}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white sm:h-9 sm:w-9">S</span>
            <span className="hidden truncate text-base font-semibold sm:block">Shikshak Diary</span>
          </div>
          {orgOptions.length > 0 && (
            <select aria-label={tx("क्याम्पस", "Campus")} className="h-9 min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium sm:flex-initial sm:max-w-[14rem] sm:text-sm dark:border-slate-700 dark:bg-slate-800" value={activeOrgId} onChange={(e) => setActiveOrg(e.target.value)}>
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
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1.5">
          <OfflineSyncBadge />
          <NotificationBell />
          <div className="relative">
            <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 sm:h-10 sm:w-10 dark:text-slate-300 dark:hover:bg-slate-800" aria-expanded={settingsOpen} aria-label={tx("सेटिङ", "Settings")} onClick={() => setSettingsOpen((v) => !v)}>
              <Settings className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden="true" />
            </button>
            {settingsOpen && (
              <div className="fixed left-3 right-3 top-16 z-50 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-72 dark:border-slate-700 dark:bg-slate-900">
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
          <ProfileMenu />
          </div>
        </div>

        {/* माथिको मेनु: सबमेनु तल झुण्डिन्छ */}
        <nav aria-label={tx("मुख्य मेनु", "Main menu")} className="hidden bg-indigo-700 lg:block dark:bg-indigo-900">
          <div className="flex flex-nowrap items-center gap-0.5 px-3 py-1 xl:gap-1 xl:px-5">
            {visible.map((m) =>
              m.to ? (
                <NavLink key={m.key} to={m.to} end className={() => topCls(isLeafActive(m.to as string))} onMouseEnter={() => prefetchRoute(pathOf(m.to as string))}>
                  <m.icon className="h-4 w-4" aria-hidden="true" />{label(m)}
                </NavLink>
              ) : (
                <div key={m.key} className="relative" onMouseEnter={() => setOpenMenu(m.key)} onMouseLeave={() => setOpenMenu((v) => (v === m.key ? null : v))}>
                  <button type="button" aria-haspopup="menu" aria-expanded={openMenu === m.key} onClick={() => setOpenMenu(openMenu === m.key ? null : m.key)} className={topCls(menuActive(m) || openMenu === m.key)}>
                    <m.icon className="h-4 w-4" aria-hidden="true" />{label(m)}<ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {openMenu === m.key && (
                    <div role="menu" className="absolute left-0 top-full z-50 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      {(m.children ?? []).filter((c) => c.show).map((c) =>
                        c.children && c.children.some((g) => g.show) ? (
                          <div key={c.en} className="group/sub relative">
                            <div className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[13px] font-medium transition-colors ${c.children.some((g) => isLeafActive(g.to)) ? "border-indigo-300 bg-indigo-50/90 font-semibold text-indigo-700 dark:border-indigo-600/70 dark:bg-indigo-950/80 dark:text-indigo-200" : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800"}`}>
                              <span className="flex items-center gap-2.5"><c.icon className="h-4 w-4 text-indigo-600" aria-hidden="true" />{label(c)}</span>
                              <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                            </div>
                            <div className="invisible absolute left-full top-0 z-50 ml-1 w-72 rounded-xl border border-slate-200 bg-white p-2 opacity-0 shadow-xl transition-all group-hover/sub:visible group-hover/sub:opacity-100 dark:border-slate-700 dark:bg-slate-900">
                              {c.children.filter((g) => g.show).map((g) => (
                                <NavLink key={g.to} to={g.to} role="menuitem" onMouseEnter={() => prefetchRoute(pathOf(g.to))} onClick={() => setOpenMenu(null)}
                                  className={() => `flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[13px] font-medium transition-colors ${isLeafActive(g.to) ? "border-indigo-300 bg-indigo-50/90 font-semibold text-indigo-700 dark:border-indigo-600/70 dark:bg-indigo-950/80 dark:text-indigo-200" : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800"}`}>
                                  <g.icon className="h-4 w-4 text-indigo-600" aria-hidden="true" />{label(g)}
                                </NavLink>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <NavLink key={c.to} to={c.to} role="menuitem" onMouseEnter={() => prefetchRoute(pathOf(c.to))} onClick={() => setOpenMenu(null)}
                            className={() => `flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[13px] font-medium transition-colors ${isLeafActive(c.to) ? "border-indigo-300 bg-indigo-50/90 font-semibold text-indigo-700 dark:border-indigo-600/70 dark:bg-indigo-950/80 dark:text-indigo-200" : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800"}`}>
                            <c.icon className="h-4 w-4 text-indigo-600" aria-hidden="true" />{label(c)}
                          </NavLink>
                        ),
                      )}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </nav>

        {/* खुला पृष्ठ र सबमेनुका छुट्टाछुट्टै Tab (खोल्न र बन्द गर्न मिल्ने) */}
        <div className="flex items-end gap-1 overflow-x-auto border-t border-slate-200 bg-slate-100 px-3 pt-1.5 no-scrollbar dark:border-slate-800 dark:bg-slate-900" role="tablist" aria-label={tx("खुला पृष्ठ", "Open pages")}>
          {tabs.map((k) => {
            const active = k === currentKey;
            const leaf = leafFor(k);
            const TabIcon = leaf?.icon;
            return (
              <div key={k} className={`group flex shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-3 py-1.5 text-xs sm:text-[13px] transition-colors ${active ? "border-slate-200 bg-white font-semibold text-indigo-700 shadow-sm dark:border-slate-700 dark:bg-slate-950 dark:text-indigo-200" : "border-transparent text-slate-600 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
                <button type="button" role="tab" aria-selected={active} onClick={() => navigate(k)} className="inline-flex max-w-[13rem] items-center gap-1.5 truncate">
                  {TabIcon && <TabIcon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-indigo-600 dark:text-indigo-300" : "text-slate-400"}`} aria-hidden="true" />}
                  <span className="truncate">{titleFor(k)}</span>
                </button>
                {k !== "/" && (
                  <button type="button" onClick={() => closeTab(k)} aria-label={tx("Tab बन्द गर्नुहोस्", "Close tab")} className="inline-flex h-4 w-4 items-center justify-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200">
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </header>

      {/* मोबाइल नेटिभ शैलीको स्लाइड-आउट ड्रअर (माथि प्रोफाइल कार्ड + सफा सेतो मेनु + तल थिम/भाषा/लग-आउट) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]" aria-label={tx("बन्द गर्नुहोस्", "Close")} onClick={() => setDrawerOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col bg-white text-slate-800 shadow-2xl dark:bg-slate-900 dark:text-slate-100">
            {/* शीर्ष प्रोफाइल बक्स */}
            <div className="bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 px-4 pb-4 pt-5 text-white">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 text-base font-bold text-white ring-2 ring-white/40">
                    {userInitials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold leading-tight">{userFullName || "Shikshak Diary"}</p>
                    <span className="mt-1 inline-block rounded-full bg-white/20 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                      {roleLabel}
                    </span>
                  </div>
                </div>
                <button type="button" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/85 hover:bg-white/15" onClick={() => setDrawerOpen(false)} aria-label={tx("बन्द गर्नुहोस्", "Close")}>
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              {activeCampusName && (
                <p className="mt-2.5 truncate rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-medium text-indigo-100">
                  {activeCampusName}
                </p>
              )}
            </div>

            {/* मेनु सूची: प्रोफाइल, पासवर्ड परिवर्तन, क्याम्पस प्रोफाइल, विद्यार्थी, सेटअप र अन्य मेनु */}
            <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-3">
              <div className="mb-2 space-y-0.5 border-b border-slate-100 pb-2 dark:border-slate-800">
                <NavLink
                  to="/account"
                  onClick={() => setDrawerOpen(false)}
                  className={() =>
                    `flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors ${
                      location.pathname === "/account" && !location.hash
                        ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`
                  }
                >
                  <User className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>{tx("आफ्नो प्रोफाइल", "My Profile")}</span>
                </NavLink>
                <NavLink
                  to="/account#password"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <KeyRound className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  <span>{tx("पासवर्ड परिवर्तन", "Change Password")}</span>
                </NavLink>
                {(can.campusAdmin || can.deptHead || can.teacher) && (
                  <NavLink
                    to="/campus"
                    onClick={() => setDrawerOpen(false)}
                    className={() =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors ${
                        location.pathname === "/campus"
                          ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`
                    }
                  >
                    <School className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>{tx("क्याम्पस प्रोफाइल", "Campus Profile")}</span>
                  </NavLink>
                )}
                {(can.campusAdmin || can.deptHead) && (
                  <NavLink
                    to="/students"
                    onClick={() => setDrawerOpen(false)}
                    className={() =>
                      `flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-colors ${
                        location.pathname === "/students"
                          ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`
                    }
                  >
                    <Users className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span>{tx("विद्यार्थी", "Students")}</span>
                  </NavLink>
                )}
              </div>

              {visible.filter((m) => m.key !== "students").map((m) =>
                m.to ? (
                  <NavLink
                    key={m.key}
                    to={m.to}
                    end
                    onClick={() => setDrawerOpen(false)}
                    className={() =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        isLeafActive(m.to as string)
                          ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`
                    }
                  >
                    <m.icon className="h-4.5 w-4.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <span className="truncate">{label(m)}</span>
                  </NavLink>
                ) : (
                  <div key={m.key}>
                    <button
                      type="button"
                      aria-expanded={expanded === m.key}
                      onClick={() => setExpanded(expanded === m.key ? null : m.key)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                        menuActive(m)
                          ? "bg-indigo-50/70 font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-3">
                        <m.icon className="h-4.5 w-4.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                        <span className="truncate">{label(m)}</span>
                      </span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded === m.key ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>
                    {expanded === m.key && (
                      <div className="ml-5 mt-0.5 space-y-0.5 border-l-2 border-indigo-100 pl-2.5 dark:border-slate-700">
                        {(m.children ?? []).filter((c) => c.show).map((c) =>
                          c.children && c.children.some((g) => g.show) ? (
                            <div key={c.en} className="space-y-0.5 py-0.5">
                              <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold text-slate-500 dark:text-slate-400">
                                <c.icon className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
                                <span className="truncate">{label(c)}</span>
                              </div>
                              <div className="ml-4 space-y-0.5 border-l border-indigo-100 pl-2 dark:border-slate-700">
                                {c.children.filter((g) => g.show).map((g) => (
                                  <NavLink
                                    key={g.to}
                                    to={g.to}
                                    onClick={() => setDrawerOpen(false)}
                                    className={() =>
                                      `flex items-center gap-2 rounded-lg px-2 py-1.5 text-[12.5px] transition-colors ${
                                        isLeafActive(g.to)
                                          ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                      }`
                                    }
                                  >
                                    <g.icon className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
                                    <span className="truncate">{label(g)}</span>
                                  </NavLink>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <NavLink
                              key={c.to}
                              to={c.to}
                              onClick={() => setDrawerOpen(false)}
                              className={() =>
                                `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                                  isLeafActive(c.to)
                                    ? "bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200"
                                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                }`
                              }
                            >
                              <c.icon className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
                              <span className="truncate">{label(c)}</span>
                            </NavLink>
                          ),
                        )}
                      </div>
                    )}
                  </div>
                )
              )}
            </nav>

            {/* तल द्रुत थिम, भाषा र लग-आउट */}
            <div className="space-y-2 border-t border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />}
                  {theme === "dark" ? tx("उज्यालो", "Light") : tx("गाढा", "Dark")}
                </button>
                <button
                  type="button"
                  onClick={() => setLang(lang === "ne" ? "en" : "ne")}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {lang === "ne" ? "English" : "नेपाली"}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  clearAllDrafts(profile?.id);
                  void signOut();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("लग-आउट", "Log Out")}
              </button>
            </div>
          </aside>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl px-3 pb-24 pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-6">
        {tabs.map((k) => (
          <TabPane key={k} active={k === currentKey}>
            {cache.current.get(k)}
          </TabPane>
        ))}
      </main>
      <MobileBottomNav onOpenMenu={() => setDrawerOpen(true)} />
      {(can.teacher || can.deptHead || can.campusAdmin) && <FloatingDiaryButton />}
      <GlobalNoticePopup />
    </div>
  );
}

/** एउटा tab: माथि फारम स्लट, तल पृष्ठ। Hidden भए पनि mount रहन्छ (अवस्था कायम)। */
function TabPane({ active, children }: { active: boolean; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <div hidden={!active}>
      <div ref={setSlot} className="mb-6 empty:hidden" />
      <FormSlotContext.Provider value={slot}>{children}</FormSlotContext.Provider>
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

function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { v: string; l: string; icon?: IconType }[] }) {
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
