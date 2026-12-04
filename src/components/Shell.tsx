import { useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useT, type Lang } from "../lib/i18n";

interface Item { to: string; ne: string; en: string; show: boolean }
interface Group { key: string; ne: string; en: string; show: boolean; children: Item[] }
interface Tab { to: string; ne: string; en: string; closable: boolean }

/**
 * मुख्य निलो मेनु: मेनुमा थिचेमा उप-मेनु त्यसैको मुनि झुण्डिन्छ।
 * कुनै पनि पृष्ठ खोल्दा त्यो tab बन्छ; tab मा × ले बन्द गर्छ।
 */
export default function Shell() {
  const { profile, can, orgOptions, activeOrgId, setActiveOrg, signOut } = useAuth();
  const { lang, setLang, tx, pick } = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const top: Item[] = [
    { to: "/", ne: "गृहपृष्ठ", en: "Home", show: true },
    { to: "/account", ne: "मेरो खाता", en: "My account", show: true },
    { to: "/superadmins", ne: "सुपर एडमिन", en: "Super admins", show: can.superAdmin },
    { to: "/plans", ne: "शिक्षण योजना", en: "Teaching plans", show: can.teacher || can.deptHead || can.campusAdmin },
    { to: "/diary", ne: "दैनिक डायरी", en: "Daily diary", show: can.teacher },
    { to: "/calendar", ne: "वार्षिक भित्तेपात्रो", en: "Annual calendar", show: true },
  ];

  const groups: Group[] = [
    {
      key: "setup", ne: "सेटअप", en: "Setup", show: can.campusAdmin || can.superAdmin,
      children: [
        { to: "/orgs", ne: "क्याम्पस सूची", en: "Organizations", show: can.superAdmin },
        { to: "/campus", ne: "क्याम्पस प्रोफाइल", en: "Campus profile", show: can.campusAdmin },
        { to: "/departments", ne: "विभाग र कार्यक्रम", en: "Departments & programs", show: can.campusAdmin },
        { to: "/classes", ne: "कक्षा र सेक्सन", en: "Classes & sections", show: can.campusAdmin },
        { to: "/subjects", ne: "विषय", en: "Subjects", show: can.campusAdmin },
        { to: "/students", ne: "विद्यार्थी", en: "Students", show: can.campusAdmin || can.deptHead },
        { to: "/members", ne: "सदस्य", en: "Members", show: can.campusAdmin },
        { to: "/years", ne: "शैक्षिक वर्ष", en: "Academic years", show: can.campusAdmin },
        { to: "/setup/annual-calendar", ne: "वार्षिक भित्तेपात्रो सेटिङ", en: "Annual calendar settings", show: can.campusAdmin },
      ],
    },
    {
      key: "department", ne: "विभाग व्यवस्थापन", en: "Department management",
      show: can.campusAdmin || can.deptHead || can.teacher,
      children: [
        { to: "/department/academic-calendar", ne: "शैक्षिक कार्यतालिका", en: "Academic calendar", show: can.campusAdmin || can.deptHead || can.teacher },
      ],
    },
  ];

  const visibleTop = top.filter((i) => i.show);
  const visibleGroups = groups.filter((g) => g.show && g.children.some((c) => c.show));
  const allItems = useMemo(() => [...top, ...groups.flatMap((g) => g.children)], [can]); // eslint-disable-line react-hooks/exhaustive-deps
  const label = (i: { ne: string; en: string }) => (lang === "ne" ? i.ne : i.en);

  // खुला tab हरू
  const [tabs, setTabs] = useState<Tab[]>([{ to: "/", ne: "गृहपृष्ठ", en: "Home", closable: false }]);

  // URL परिवर्तन हुँदा त्यो पृष्ठ tab मा थपिन्छ
  useEffect(() => {
    const path = location.pathname;
    const item = allItems.find((i) => i.to === path);
    if (!item) return;
    setTabs((cur) => (cur.some((t) => t.to === path) ? cur : [...cur, { to: item.to, ne: item.ne, en: item.en, closable: item.to !== "/" }]));
  }, [location.pathname, allItems]);

  // बाहिर थिचेमा dropdown बन्द
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenGroup(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const closeTab = (to: string) => {
    const remaining = tabs.filter((t) => t.to !== to);
    setTabs(remaining);
    if (location.pathname === to) {
      const last = remaining[remaining.length - 1];
      navigate(last ? last.to : "/");
    }
  };

  const switcher = orgOptions.length > 1 ? (
    <select
      className="rounded-md border border-white/40 bg-white/10 px-2 py-1 text-sm text-white"
      value={activeOrgId}
      onChange={(e) => setActiveOrg(e.target.value)}
      aria-label={tx("क्याम्पस", "Campus")}
    >
      {orgOptions.map((o) => (
        <option key={o.id} value={o.id} className="text-slate-900">{pick(o.name, o.name_en)}</option>
      ))}
    </select>
  ) : null;

  const mainBtn = "whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold text-white/90 hover:bg-white/10";
  const mainActive = "bg-white/20 text-white";

  return (
    <div className="min-h-screen">
      <header className="hidden items-center justify-between gap-4 bg-slate-900 px-5 py-2 text-white md:flex">
        <div className="text-lg font-bold">{tx("शिक्षक डायरी", "Shikshak Diary")}</div>
        <div className="flex items-center gap-3">
          {switcher}
          <div className="flex gap-1">
            <button className={lang === "ne" ? "rounded bg-white/20 px-2 py-1 text-xs" : "rounded px-2 py-1 text-xs hover:bg-white/10"} onClick={() => setLang("ne" as Lang)}>नेपाली</button>
            <button className={lang === "en" ? "rounded bg-white/20 px-2 py-1 text-xs" : "rounded px-2 py-1 text-xs hover:bg-white/10"} onClick={() => setLang("en" as Lang)}>English</button>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 overflow-hidden rounded-full border border-white/40 bg-white/10">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs font-bold">{(profile?.full_name || profile?.email || "?").slice(0, 1).toUpperCase()}</div>
              )}
            </div>
            <span className="text-sm text-white/90">{profile?.full_name || profile?.email}</span>
          </div>
          <button className="rounded-md border border-white/40 px-3 py-1 text-sm hover:bg-white/10" onClick={() => void signOut()}>{tx("बाहिर निस्कनुहोस्", "Sign out")}</button>
        </div>
      </header>

      {/* मुख्य निलो मेनु + तलको dropdown */}
      <nav ref={navRef} className="relative hidden bg-brand md:block">
        <div className="flex items-center gap-1 px-4">
          {visibleTop.map((i) => (
            <button
              key={i.to}
              type="button"
              onClick={() => { setOpenGroup(null); navigate(i.to); }}
              className={`${mainBtn} ${location.pathname === i.to ? mainActive : ""}`}
            >
              {label(i)}
            </button>
          ))}
          {visibleGroups.map((g) => {
            const open = openGroup === g.key;
            return (
              <div key={g.key} className="relative" onMouseEnter={() => setOpenGroup(g.key)} onMouseLeave={() => setOpenGroup(null)}>
                <button
                  type="button"
                  onClick={() => setOpenGroup(g.key)}
                  aria-expanded={open}
                  className={`${mainBtn} ${open ? mainActive : ""}`}
                >
                  {label(g)} {open ? "▴" : "▾"}
                </button>
                {open && (
                  <div className="absolute left-0 top-full z-40 mt-0 min-w-[16rem] overflow-hidden rounded-b-lg border border-slate-200 bg-white py-1 shadow-xl">
                    {g.children.filter((c) => c.show).map((c) => (
                      <button
                        key={c.to}
                        type="button"
                        onClick={() => { setOpenGroup(null); navigate(c.to); }}
                        className={`block w-full px-4 py-2 text-left text-sm ${location.pathname === c.to ? "bg-brand text-white" : "text-slate-800 hover:bg-slate-100"}`}
                      >
                        {label(c)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </nav>

      {/* खुला पृष्ठहरूको tab पट्टी */}
      <div className="flex items-end gap-1 overflow-x-auto no-scrollbar whitespace-nowrap border-b border-slate-200 bg-slate-100 px-3 pt-2">
        {tabs.map((t) => {
          const active = location.pathname === t.to;
          return (
            <div
              key={t.to}
              className={`flex shrink-0 items-center gap-2 rounded-t-lg border border-b-0 px-3 py-1.5 text-sm ${active ? "border-slate-300 bg-white font-semibold text-brand" : "border-transparent bg-slate-200 text-slate-600 hover:bg-slate-50"}`}
            >
              <button type="button" onClick={() => navigate(t.to)} className="whitespace-nowrap">{label(t)}</button>
              {t.closable && (
                <button type="button" aria-label={tx("बन्द गर्नुहोस्", "Close")} onClick={() => closeTab(t.to)} className="rounded px-1 text-slate-500 hover:bg-slate-200 hover:text-red-600">×</button>
              )}
            </div>
          );
        })}
      </div>

      {/* मोबाइल */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-white md:hidden">
        <span className="font-bold">{tx("शिक्षक डायरी", "Shikshak Diary")}</span>
        <div className="flex items-center gap-1">
          {switcher}
          <button className="rounded px-2 py-1 text-xs hover:bg-white/10" onClick={() => setLang(lang === "ne" ? ("en" as Lang) : ("ne" as Lang))}>{lang === "ne" ? "EN" : "ne"}</button>
          <button className="rounded border border-white/40 px-2 py-1 text-xs" onClick={() => void signOut()}>{tx("बाहिर", "Out")}</button>
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-slate-200 bg-white md:hidden">
        {[...visibleTop, ...visibleGroups.flatMap((g) => g.children.filter((c) => c.show))].map((i) => (
          <button key={i.to} type="button" onClick={() => navigate(i.to)} className={`min-w-[5.5rem] flex-1 whitespace-nowrap px-2 py-3 text-center text-xs font-semibold ${location.pathname === i.to ? "text-brand" : "text-slate-500"}`}>
            {label(i)}
          </button>
        ))}
      </nav>

      <main className="p-4 pb-24 md:p-6 md:pb-8">
        <Outlet />
      </main>
    </div>
  );
}
