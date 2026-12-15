import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { isStaff, signOut, useCloud } from "@/lib/cloud";
import { menuKey, useAccess } from "@/lib/access";

// Simple inline icons (no extra package needed)
const P: Record<string, string> = {
  home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zM8 7h7",
  plan: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h6",
  users:
    "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1M17 8a3 3 0 0 1 0 6M21 20v-1a4 4 0 0 0-3-3.8",
  folder: "M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6z",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
  cal: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  sliders: "M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4",
  admin: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 11l2 2 4-4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  out: "M9 4H5v16h4M16 8l4 4-4 4M20 12H9",
  x: "M6 6l12 12M18 6L6 18",
  dept: "M4 21V8l8-5 8 5v13M9 21v-5h6v5M9 11h.01M15 11h.01",
  plus: "M12 5v14M5 12h14",
  download: "M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2",
  menu: "M4 6h16M4 12h16M4 18h16",
  chevDown: "M6 9l6 6 6-6",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35",
};

export const Icon = ({ n, size = 20 }: { n: keyof typeof P; size?: number }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={P[n]} />
  </svg>
);

/** `group` puts a small heading above this item (and the items after it) in the hanging menu. */
export type SubMenuItem = {
  labelNe: string;
  labelEn: string;
  to: string;
  tab?: string;
  group?: string;
};
export type MenuItem = {
  to: string;
  ne: string;
  en: string;
  icon: keyof typeof P;
  who: "staff" | "all" | "admin" | "rep";
  subs?: SubMenuItem[];
};

// Pages that appear under more than one menu use one shared definition, so the label and the open-page tab stay the same.
const STUDENT_ADD: SubMenuItem = {
  labelNe: "विद्यार्थी थप्ने / तान्ने",
  labelEn: "Add / Pull Students",
  to: "/students",
  tab: "add",
};
const STUDENT_LIST: SubMenuItem = {
  labelNe: "विद्यार्थी सूची",
  labelEn: "Student List",
  to: "/students",
  tab: "list",
};
const STUDENT_REMOVE: SubMenuItem = {
  labelNe: "गल्ती थपिएका विद्यार्थी हटाउने",
  labelEn: "Remove Wrong Students",
  to: "/students",
  tab: "remove",
};
const STUDENT_UPGRADE: SubMenuItem = {
  labelNe: "पूरै कक्षा अपग्रेड",
  labelEn: "Upgrade a Whole Class",
  to: "/students",
  tab: "upgrade",
};
const YEAR_LIST: SubMenuItem = {
  labelNe: "शैक्षिक वर्षहरू",
  labelEn: "Academic Years",
  to: "/years",
  tab: "years",
};
const YEAR_NEW: SubMenuItem = {
  labelNe: "नयाँ शैक्षिक वर्ष सुरु",
  labelEn: "Start New Academic Year",
  to: "/years",
  tab: "new",
};
const YEAR_SUBJECTS: SubMenuItem = {
  labelNe: "कक्षाका विषय अपग्रेड",
  labelEn: "Class Subjects of the Year",
  to: "/years",
  tab: "subjects",
};

export const MENU_ITEMS: MenuItem[] = [
  { to: "/", ne: "गृह", en: "Home", icon: "home", who: "all" },
  { to: "/sqc", ne: "SQC", en: "SQC", icon: "plan", who: "rep" },
  {
    to: "/diary",
    ne: "दैनिक डायरी",
    en: "Daily Diary",
    icon: "book",
    who: "staff",
    subs: [
      { labelNe: "दैनिक डायरी र हाजिरी", labelEn: "Daily Diary & Attendance", to: "/diary" },
    ],
  },
  {
    to: "/plans",
    ne: "योजना",
    en: "Plans",
    icon: "plan",
    who: "staff",
    subs: [
      {
        labelNe: "वार्षिक / एकाइ योजना",
        labelEn: "Annual / Unit Plan",
        to: "/plans",
        tab: "annual",
      },
      {
        labelNe: "मासिक र दैनिक योजना",
        labelEn: "Monthly & Daily Plans",
        to: "/plans",
        tab: "plans",
      },
      { labelNe: "पाठ योजना (Lesson Plan)", labelEn: "Lesson Plans", to: "/plans", tab: "lesson" },
      {
        labelNe: "मिश्रित पाठ योजना",
        labelEn: "Blended Lesson Plans",
        to: "/plans",
        tab: "blended",
      },
    ],
  },
  {
    to: "/records",
    ne: "अभिलेख",
    en: "Records",
    icon: "folder",
    who: "staff",
    subs: [
      {
        labelNe: "विद्यार्थी मूल्याङ्कन र परीक्षा",
        labelEn: "Student Assessments & Exams",
        to: "/records",
        tab: "assess",
      },
      { labelNe: "आन्तरिक मूल्याङ्कन", labelEn: "Internal Evaluation", to: "/records", tab: "eval" },
      {
        labelNe: "अनुसन्धान र अतिरिक्त क्रियाकलाप",
        labelEn: "Research & Other Activities",
        to: "/records",
        tab: "acts",
      },
      {
        labelNe: "सहकर्मी शिक्षण अवलोकन",
        labelEn: "Peer Teaching Observation",
        to: "/records",
        tab: "peer",
      },
      { labelNe: "आजका टिपोट", labelEn: "Today's Notes", to: "/records", tab: "notes" },
      { labelNe: "रिमाइन्डर र कार्यहरू", labelEn: "Reminders", to: "/records", tab: "rem" },
      { labelNe: "शिक्षक बिदा अभिलेख", labelEn: "Leave Record", to: "/records", tab: "leave" },
    ],
  },
  {
    to: "/reports",
    ne: "प्रतिवेदन",
    en: "Reports",
    icon: "chart",
    who: "staff",
    subs: [
      {
        labelNe: "मासिक कार्यसम्पादन प्रतिवेदन",
        labelEn: "Monthly Performance Report",
        to: "/reports",
        tab: "month",
      },
      { labelNe: "दैनिक प्रतिवेदन", labelEn: "Daily Activity Report", to: "/reports", tab: "day" },
      {
        labelNe: "विद्यार्थी हाजिरी र प्रगति",
        labelEn: "Student Attendance & Marks Report",
        to: "/reports",
        tab: "student",
      },
      {
        labelNe: "योजना र प्रगति तुलना",
        labelEn: "Plan vs Actual Progress",
        to: "/reports",
        tab: "progress",
      },
      {
        labelNe: "सहकर्मी पृष्ठपोषण प्रतिवेदन",
        labelEn: "Peer Observation Feedback",
        to: "/reports",
        tab: "peer",
      },
      {
        labelNe: "टिपोट र विशेष कार्यक्रम",
        labelEn: "Notes & Special Events",
        to: "/reports",
        tab: "notes",
      },
      {
        labelNe: "पेस गरिएका प्रतिवेदन र जवाफ",
        labelEn: "Submitted Reports & Replies",
        to: "/reports",
        tab: "inbox",
      },
    ],
  },
  {
    to: "/department",
    ne: "विभागीय व्यवस्थापन",
    en: "Department",
    icon: "dept",
    who: "staff",
    subs: [
      {
        labelNe: "विभागको सारांश",
        labelEn: "Department Overview",
        to: "/department",
        tab: "overview",
      },
      {
        labelNe: "विभागीय वार्षिक योजना",
        labelEn: "Department Plans",
        to: "/department",
        tab: "plans",
      },
      {
        labelNe: "विभागीय गतिविधिहरू",
        labelEn: "Department Activities",
        to: "/department",
        tab: "activities",
      },
      {
        labelNe: "शैक्षिक क्यालेन्डर (कक्षागत)",
        labelEn: "Class Academic Calendar",
        to: "/department",
        tab: "calendar",
      },
      {
        labelNe: "कक्षा अवलोकन तथा सुपरीवेक्षण",
        labelEn: "Class Supervision & Observations",
        to: "/department",
        tab: "supervision",
      },
      { labelNe: "बजेट तथा खर्च", labelEn: "Budget & Expenses", to: "/department", tab: "budget" },
      {
        labelNe: "विभागीय प्रतिवेदन",
        labelEn: "Department Reports",
        to: "/department",
        tab: "reports",
      },
    ],
  },
  {
    to: "/sqc",
    ne: "SQC",
    en: "Student Quality Control",
    icon: "shield",
    who: "all",
    subs: [
      { labelNe: "SQC प्रतिवेदन सूची", labelEn: "SQC Reports List", to: "/sqc", tab: "list" },
      { labelNe: "नयाँ SQC रिपोर्ट", labelEn: "New SQC Report", to: "/sqc", tab: "new" },
      { labelNe: "SQC सारांश", labelEn: "SQC Summary", to: "/sqc", tab: "summary" },
      { labelNe: "SQC सेटअप", labelEn: "SQC Setup", to: "/sqc", tab: "setup" },
    ],
  },
  {
    to: "/setup",
    ne: "सेटअप",
    en: "Setups",
    icon: "sliders",
    who: "staff",
    subs: [
      {
        labelNe: "कक्षा र विषय व्यवस्थापन",
        labelEn: "Classes & Subjects",
        to: "/setup",
        tab: "classes",
      },
      { labelNe: "शिक्षक विवरण", labelEn: "Teachers Details", to: "/setup", tab: "teachers" },
      {
        labelNe: "क्याम्पस वार्षिक क्यालेन्डर",
        labelEn: "Campus Annual Calendar",
        to: "/setup",
        tab: "calendar",
      },
      { labelNe: "सबै सेटअप एकैपटक", labelEn: "All Setup Sections", to: "/setup", tab: "all" },
      { ...STUDENT_ADD, group: "Students · विद्यार्थी" },
      STUDENT_LIST,
      STUDENT_REMOVE,
      STUDENT_UPGRADE,
      { ...YEAR_LIST, group: "Academic years · शैक्षिक वर्ष" },
      YEAR_NEW,
      YEAR_SUBJECTS,
    ],
  },
  {
    to: "/years",
    ne: "शैक्षिक वर्ष",
    en: "Academic years",
    icon: "cal",
    who: "staff",
    subs: [YEAR_LIST, YEAR_NEW, YEAR_SUBJECTS],
  },
  {
    to: "/admin",
    ne: "प्रशासन",
    en: "Admin",
    icon: "admin",
    who: "admin",
    subs: [
      {
        labelNe: "प्रयोगकर्ता र खाता व्यवस्थापन",
        labelEn: "User Accounts & Roles",
        to: "/admin",
        tab: "accounts",
      },
      {
        labelNe: "संस्थागत प्रोफाइल र विभाग सेटअप",
        labelEn: "Profile & Campus Setup",
        to: "/admin",
        tab: "campus",
      },
      { labelNe: "साप्ताहिक बिदा", labelEn: "Weekly Holidays", to: "/admin", tab: "weekly" },
      { labelNe: "पप-अप सूचना", labelEn: "Popup Notices", to: "/admin", tab: "notice" },
    ],
  },
  {
    to: "/account",
    ne: "मेरो खाता",
    en: "My account",
    icon: "user",
    who: "all",
    subs: [
      { labelNe: "प्रोफाइल हेर्नुहोस्", labelEn: "View Profile", to: "/account", tab: "profile" },
      { labelNe: "पासवर्ड परिवर्तन", labelEn: "Change Password", to: "/account", tab: "password" },
      { labelNe: "थिम परिवर्तन", labelEn: "Change Theme", to: "/account", tab: "theme" },
    ],
  },
];

export function useShell() {
  const c = useCloud();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const signed = c.status === "ready" && !!c.userId && !!c.me && c.roles.length > 0 && !c.loadError;
  const local = c.status === "anon" && c.localMode;
  const staff = local || (signed && isStaff(c.roles));
  const admin = signed && c.roles.includes("admin");
  const visible = path === "/login" ? false : signed || local;
  const roleItems = MENU_ITEMS.filter((i) =>
    i.who === "all"
      ? signed || (local && i.to !== "/account")
      : i.who === "rep"
        ? signed && !staff
        : i.who === "staff"
          ? staff
          : admin,
  );
  const access = useAccess();
  const items = roleItems
    .map((i) =>
      i.subs ? { ...i, subs: i.subs.filter((s) => access.allows(menuKey(s.to, s.tab))) } : i,
    )
    .filter((i) => (i.subs ? i.subs.length > 0 : access.allows(i.to)));
  const active = (to: string) =>
    to === "/" ? path === "/" : path === to || path.startsWith(to + "/");
  return { c, path, signed, local, staff, admin, visible, items, active };
}

/**
 * Requirement: "दुइ तर्फ मेनुबार चाहिदैन साइडको हटाउ"
 * Desktop sidebar is removed completely. Desktop navigation is handled entirely by the clean top horizontal menu bar.
 */
export function Sidebar() {
  return null;
}

/** Phones: Fixed app-style bottom navigation + floating quick action button + "More" bottom sheet. */
export function BottomNav() {
  const { signed, local, staff, visible, items, active, path } = useShell();
  const [more, setMore] = useState(false);
  const nav = useNavigate();
  useEffect(() => {
    setMore(false);
  }, [path]);
  if (!visible) return null;

  const primary = staff ? ["/", "/plans", "/diary", "/reports"] : ["/", "/sqc", "/account"];
  const main = primary.map((to) => items.find((i) => i.to === to)).filter(Boolean) as MenuItem[];
  const rest = items.filter((i) => !primary.includes(i.to));

  const cell = (on: boolean): string =>
    `relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
      on ? "text-primary" : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <>
      {/* Floating Quick Action Button on Mobile for instant Daily Diary entry */}
      {staff && path !== "/diary" && !more && (
        <Link
          to="/diary"
          className="no-print fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-1 rounded-full bg-primary px-3 py-2 text-xs font-bold text-primary-foreground shadow-lg ring-2 ring-background transition-transform active:scale-95 md:hidden"
          title="आजको दैनिक डायरी लेख्नुहोस् · Quick Daily Diary"
        >
          <Icon n="plus" size={15} />
          <span>Daily Diary</span>
        </Link>
      )}

      {more && (
        <div className="no-print fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true">
          <button
            className="absolute inset-0 bg-foreground/45 backdrop-blur-[2px]"
            aria-label="Close"
            onClick={() => setMore(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl border-t border-border bg-card p-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-muted-foreground/25" />
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img src="/icon-192.png" alt="" className="h-6 w-6 rounded-md" />
                <span className="text-base font-bold text-foreground">All Menus</span>
              </div>
              <button
                className="rounded-full bg-muted p-2 text-muted-foreground hover:text-foreground"
                onClick={() => setMore(false)}
                aria-label="Close"
              >
                <Icon n="x" size={18} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {rest.map((i) => (
                <Link
                  key={i.to}
                  to={i.to}
                  className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border p-2.5 text-center text-xs font-semibold transition-all ${
                    active(i.to)
                      ? "border-primary bg-primary/10 text-primary shadow-sm"
                      : "border-border bg-muted/30 text-foreground hover:bg-muted"
                  }`}
                >
                  <Icon n={i.icon} size={22} />
                  <span className="leading-tight">{i.en}</span>
                </Link>
              ))}
              {!signed && local && (
                <Link
                  to="/profiles"
                  className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-muted/30 p-2.5 text-center text-xs font-semibold"
                >
                  <Icon n="user" size={22} />
                  <span>Profiles</span>
                </Link>
              )}
              {signed && (
                <button
                  className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-destructive/30 bg-destructive/5 p-2.5 text-center text-xs font-semibold text-destructive"
                  onClick={async () => {
                    if (await signOut()) {
                      setMore(false);
                      nav({ to: "/login" });
                    }
                  }}
                >
                  <Icon n="out" size={22} />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <nav
        className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        aria-label="Main navigation"
      >
        {main.map((i) => {
          const on = active(i.to);
          return (
            <Link key={i.to} to={i.to} className={cell(on)}>
              {on && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
              <Icon n={i.icon} size={20} />
              <span>{i.en}</span>
            </Link>
          );
        })}
        <button className={cell(more)} onClick={() => setMore((v) => !v)} aria-expanded={more}>
          <Icon n="more" size={20} />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}

/**
 * ShellFrame: locks desktop viewport so the Top Menu stays 100% FIXED at top
 * while only the inner content area scrolls.
 */
export function ShellFrame({ children }: { children: ReactNode }) {
  return (
    <div className="print-scroll-reset min-h-screen md:h-screen md:overflow-hidden">{children}</div>
  );
}
