import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useT, type Lang } from "../lib/i18n";

interface Item { to: string; ne: string; en: string; show: boolean }
interface Group { key: string; ne: string; en: string; show: boolean; children: Item[] }

/** माथिको निलो मेनु बार; उप-मेनु त्यसैको तल खुल्छ. एक भन्दा बढी मेनु एकैपटक खुल्छन्. */
export default function Shell() {
  const { profile, can, orgOptions, activeOrgId, setActiveOrg, signOut } = useAuth();
  const { lang, setLang, tx, pick } = useT();
  const [openKeys, setOpenKeys] = useState<string[]>([]);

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
        { to: "/members", ne: "सदस्य", en: "Members", show: can.campusAdmin },
        { to: "/students", ne: "विद्यार्थी", en: "Students", show: can.campusAdmin || can.deptHead },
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
  const label = (i: { ne: string; en: string }) => (lang === "ne" ? i.ne : i.en);
  const toggle = (key: string) => setOpenKeys((k) => (k.includes(key) ? k.filter((x) => x !== key) : [...k, key]));
  const mobileItems: Item[] = [...visibleTop, ...visibleGroups.flatMap((g) => g.children.filter((c) => c.show))];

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

  const linkCls = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold ${isActive ? "bg-white/20 text-white" : "text-white/90 hover:bg-white/10"}`;

  return (
    <div className="min-h-screen">
      {/* ऊपरी पट्टी */}
      <header className="hidden items-center justify-between gap-4 bg-slate-900 px-5 py-2 text-white md:flex">
        <div className="text-lg font-bold">{tx("शिक्षक डायरी", "Shikshak Diary")}</div>
        <div className="flex items-center gap-3">
          {switcher}
          <div className="flex gap-1">
            <button className={lang === "ne" ? "rounded bg-white/20 px-2 py-1 text-xs" : "rounded px-2 py-1 text-xs hover:bg-white/10"} onClick={() => setLang("ne" as Lang)}>नेपाली</button>
            <button className={lang === "en" ? "rounded bg-white/20 px-2 py-1 text-xs" : "rounded px-2 py-1 text-xs hover:bg-white/10"} onClick={() => setLang("en" as Lang)}>English</button>
          </div>
          <span className="text-sm text-white/80">{profile?.full_name || profile?.email}</span>
          <button className="rounded-md border border-white/40 px-3 py-1 text-sm hover:bg-white/10" onClick={() => void signOut()}>{tx("बाहिर निस्कनुहोस्", "Sign out")}</button>
        </div>
      </header>

      {/* निलो मुख्य मेनु (desktop) */}
      <nav className="hidden items-center gap-1 overflow-x-auto bg-brand px-4 md:flex">
        {visibleTop.map((i) => (
          <NavLink key={i.to} to={i.to} end className={linkCls}>{label(i)}</NavLink>
        ))}
        {visibleGroups.map((g) => {
          const open = openKeys.includes(g.key);
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => toggle(g.key)}
              aria-expanded={open}
              className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-semibold ${open ? "bg-white/20 text-white" : "text-white/90 hover:bg-white/10"}`}
            >
              {label(g)} {open ? "▴" : "▾"}
            </button>
          );
        })}
      </nav>

      {/* उप-मेनु: निलो लाइनको ठीक तल, एकभन्दा बढी खुल्न सक्ने */}
      {visibleGroups.filter((g) => openKeys.includes(g.key)).map((g) => (
        <div key={g.key} className="hidden flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 shadow-sm md:flex">
          <span className="mr-2 text-xs font-bold uppercase tracking-wide text-slate-500">{label(g)}:</span>
          {g.children.filter((c) => c.show).map((c) => (
            <NavLink key={c.to} to={c.to} end className={({ isActive }) => `rounded-full px-3 py-1.5 text-sm ${isActive ? "bg-brand text-white" : "bg-slate-100 text-slate-800 hover:bg-slate-200"}`}>
              {label(c)}
            </NavLink>
          ))}
        </div>
      ))}

      {/* मोबाइल: माथिल्लो पट्टी र तल्लो मेनु */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 bg-slate-900 px-3 py-2 text-white md:hidden">
        <span className="font-bold">{tx("शिक्षक डायरी", "Shikshak Diary")}</span>
        <div className="flex items-center gap-1">
          {switcher}
          <button className="rounded px-2 py-1 text-xs hover:bg-white/10" onClick={() => setLang(lang === "ne" ? ("en" as Lang) : ("ne" as Lang))}>{lang === "ne" ? "EN" : "ne"}</button>
          <button className="rounded border border-white/40 px-2 py-1 text-xs" onClick={() => void signOut()}>{tx("बाहिर", "Out")}</button>
        </div>
      </header>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex overflow-x-auto border-t border-slate-200 bg-white md:hidden">
        {mobileItems.map((i) => (
          <NavLink key={i.to} to={i.to} end className={({ isActive }) => `min-w-[5.5rem] flex-1 whitespace-nowrap px-2 py-3 text-center text-xs font-semibold ${isActive ? "text-brand" : "text-slate-500"}`}>
            {label(i)}
          </NavLink>
        ))}
      </nav>

      <main className="p-4 pb-24 md:p-8 md:pb-8">
        <Outlet />
      </main>
    </div>
  );
}
