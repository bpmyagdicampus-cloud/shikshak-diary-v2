import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Home,
  NotebookPen,
  LayoutGrid,
  CalendarRange,
  Menu,
  X,
  FileText,
  CheckSquare,
  CalendarDays,
  StickyNote,
  Bell,
  BarChart3,
  Clock,
  School,
  ClipboardCheck,
  Layers,
  Building2,
  BookOpen,
  Award,
} from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";

interface Props {
  onOpenMenu: () => void;
}

interface QuickTile {
  to: string;
  ne: string;
  en: string;
  icon: typeof Home;
  tint: string;
  show: boolean;
}

/**
 * मोबाइल नेटिभ शैलीको Bottom Navigation Bar + बीचको गोलो Quick Access पपअप (lg भन्दा सानो स्क्रिनमा मात्र)
 */
export default function MobileBottomNav({ onOpenMenu }: Props) {
  const { can } = useAuth();
  const { tx, lang } = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const [sheetOpen, setSheetOpen] = useState(false);

  const isStaff = can.campusAdmin || can.deptHead;
  const isStudentOnly = can.student && !can.teacher && !isStaff;
  const canApprove = isStaff;
  const currentPath = location.pathname;
  const currentKey = location.pathname + location.search;

  // रुट परिवर्तन हुँदा Quick Access पपअप स्वतः बन्द हुने
  useEffect(() => {
    setSheetOpen(false);
  }, [currentKey]);

  const tiles: QuickTile[] = [
    {
      to: "/diary",
      ne: "दैनिक डायरी",
      en: "Daily Diary",
      icon: NotebookPen,
      tint: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/plans?tab=units",
      ne: "वार्षिक योजना",
      en: "Annual Plan",
      icon: FileText,
      tint: "bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/plans?tab=lessons",
      ne: "दैनिक पाठ",
      en: "Lesson Plan",
      icon: Layers,
      tint: "bg-purple-50 text-purple-600 dark:bg-purple-950/70 dark:text-purple-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/resources",
      ne: "पाठ्यसामग्री हब",
      en: "Resources Hub",
      icon: BookOpen,
      tint: "bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-300",
      show: true,
    },
    {
      to: "/growth/portfolio",
      ne: "प्राज्ञिक विकास",
      en: "Teacher CPD",
      icon: Award,
      tint: "bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300",
      show: can.teacher || isStaff || can.superAdmin,
    },
    {
      to: "/sqc",
      ne: "SQC पोर्टल",
      en: "SQC Portal",
      icon: CheckSquare,
      tint: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300",
      show: can.student || can.teacher || isStaff || can.superAdmin,
    },
    {
      to: "/department/routine",
      ne: "कक्षा रूटिन",
      en: "Class Routine",
      icon: Clock,
      tint: "bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/department/academic-calendar",
      ne: "शैक्षिक क्यालेन्डर",
      en: "Academic Cal.",
      icon: CalendarDays,
      tint: "bg-amber-50 text-amber-600 dark:bg-amber-950/70 dark:text-amber-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/records?tab=notes",
      ne: "नोट / रिमाइन्डर",
      en: "Notes",
      icon: StickyNote,
      tint: "bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/records?tab=leave",
      ne: "बिदा निवेदन",
      en: "Leave",
      icon: CalendarRange,
      tint: "bg-orange-50 text-orange-600 dark:bg-orange-950/70 dark:text-orange-300",
      show: can.teacher || isStaff,
    },
    {
      to: "/notices",
      ne: "सूचना बोर्ड",
      en: "Notices",
      icon: Bell,
      tint: "bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-300",
      show: true,
    },
    {
      to: "/reports/teachers",
      ne: "शिक्षक प्रतिवेदन",
      en: "Reports",
      icon: BarChart3,
      tint: "bg-teal-50 text-teal-600 dark:bg-teal-950/70 dark:text-teal-300",
      show: can.teacher || isStaff || can.superAdmin,
    },
    {
      to: "/plans?tab=approve",
      ne: "योजना स्वीकृति",
      en: "Approvals",
      icon: ClipboardCheck,
      tint: "bg-yellow-50 text-yellow-700 dark:bg-yellow-950/70 dark:text-yellow-300",
      show: canApprove,
    },
    {
      to: "/campus",
      ne: "क्याम्पस सेटअप",
      en: "Campus Setup",
      icon: School,
      tint: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      show: can.campusAdmin,
    },
  ].filter((t) => t.show);

  // भूमिकाअनुसार तलका मेनु बटन (डायरी हटाइयो किनकि सर्ने बटन बाहिरै छ):
  // - सुपर एडमिन: क्याम्पस | प्रतिवेदन
  // - एडमिन / विभागीय प्रमुख: विभाग | प्रतिवेदन
  // - शिक्षक: योजना | प्रतिवेदन
  // - विद्यार्थी: SQC | सूचना
  const slot2To = can.superAdmin
    ? "/orgs"
    : isStaff
      ? "/department/routine"
      : isStudentOnly
        ? "/sqc"
        : "/plans?tab=units";
  const slot2Label = can.superAdmin
    ? tx("क्याम्पस", "Campuses")
    : isStaff
      ? tx("विभाग", "Department")
      : isStudentOnly
        ? "SQC"
        : tx("योजना", "Plans");
  const Slot2Icon = can.superAdmin
    ? Building2
    : isStaff
      ? Layers
      : isStudentOnly
        ? CheckSquare
        : CalendarRange;
  const slot2Active = can.superAdmin
    ? currentPath === "/orgs"
    : isStaff
      ? currentPath.startsWith("/department")
      : isStudentOnly
        ? currentPath === "/sqc"
        : currentPath === "/plans";

  const slot4To = can.superAdmin
    ? "/reports"
    : isStudentOnly
      ? "/notices"
      : "/reports/teachers";
  const slot4Label = isStudentOnly ? tx("सूचना", "Notices") : tx("प्रतिवेदन", "Reports");
  const Slot4Icon = isStudentOnly ? Bell : BarChart3;
  const slot4Active = isStudentOnly
    ? currentPath === "/notices"
    : currentPath.startsWith("/reports") || currentPath === "/department/sqc-comparison";

  const navBtnCls = (active: boolean) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors ${
      active
        ? "text-indigo-600 dark:text-indigo-400 font-semibold"
        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
    }`;

  return (
    <>
      {/* Quick Access Bottom Sheet (बीचको गोलो बटन थिच्दा खुल्ने) */}
      {sheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden print:hidden">
          <button
            type="button"
            aria-label={tx("बन्द गर्नुहोस्", "Close")}
            onClick={() => setSheetOpen(false)}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-[1px]"
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[78vh] overflow-y-auto rounded-t-3xl border-t border-slate-200 bg-white px-4 pb-8 pt-2.5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
            <div className="mb-4 flex items-center justify-between px-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {tx("द्रुत पहुँच (Quick Access)", "Quick Access")}
              </h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label={tx("बन्द गर्नुहोस्", "Close")}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {tiles.map((t) => {
                const Icon = t.icon;
                const active = t.to.includes("?") ? currentKey === t.to : currentPath === t.to;
                return (
                  <button
                    key={t.to}
                    type="button"
                    onClick={() => {
                      setSheetOpen(false);
                      navigate(t.to);
                    }}
                    className={`flex flex-col items-center gap-2 rounded-2xl border p-3 text-center transition-all active:scale-95 ${
                      active
                        ? "border-indigo-300 bg-indigo-50/70 dark:border-indigo-600 dark:bg-indigo-950/50"
                        : "border-slate-100 bg-slate-50/60 hover:bg-slate-100/80 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${t.tint}`}>
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-700 dark:text-slate-200">
                      {lang === "ne" ? t.ne : t.en}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Navigation Bar (मोबाइलमा मात्र) */}
      <nav
        aria-label={tx("मोबाइल नेभिगेसन", "Mobile navigation")}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-900/95 print:hidden"
      >
        <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-1">
          <button type="button" onClick={() => navigate("/")} className={navBtnCls(currentPath === "/")}>
            <Home className="h-5 w-5" aria-hidden="true" />
            <span>{tx("होम", "Home")}</span>
          </button>

          <button type="button" onClick={() => navigate(slot2To)} className={navBtnCls(slot2Active)}>
            <Slot2Icon className="h-5 w-5" aria-hidden="true" />
            <span>{slot2Label}</span>
          </button>

          {/* बीचको गोलो Quick Access बटन */}
          <div className="relative flex flex-1 justify-center">
            <button
              type="button"
              onClick={() => setSheetOpen((o) => !o)}
              aria-label={tx("द्रुत पहुँच", "Quick Access")}
              aria-expanded={sheetOpen}
              className={`-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-600/35 ring-4 ring-white transition-transform active:scale-95 dark:ring-slate-900 ${
                sheetOpen ? "rotate-45" : ""
              }`}
            >
              {sheetOpen ? <X className="h-6 w-6" aria-hidden="true" /> : <LayoutGrid className="h-6 w-6" aria-hidden="true" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigate(slot4To)}
            className={navBtnCls(slot4Active)}
          >
            <Slot4Icon className="h-5 w-5" aria-hidden="true" />
            <span>{slot4Label}</span>
          </button>

          <button type="button" onClick={onOpenMenu} className={navBtnCls(false)}>
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>{tx("मेनु", "Menu")}</span>
          </button>
        </div>
      </nav>
    </>
  );
}
