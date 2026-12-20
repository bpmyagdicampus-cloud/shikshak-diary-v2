import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Megaphone, CalendarOff, GraduationCap, Bell, AlertTriangle, Users, Building2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuthStore, selectCurrentMemberships } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import {
  NOTICE_TYPE_META,
  useCampusNotices,
  type CampusNoticeRow,
  type NoticeAudience,
  type NoticeType,
} from "../../hooks/useCampusNotices";

function NoticeIcon({ type }: { type: NoticeType }) {
  const cls = "h-7 w-7 text-white";
  if (type === "urgent") return <AlertTriangle className={cls} aria-hidden="true" />;
  if (type === "holiday") return <CalendarOff className={cls} aria-hidden="true" />;
  if (type === "exam") return <GraduationCap className={cls} aria-hidden="true" />;
  if (type === "warning") return <Bell className={cls} aria-hidden="true" />;
  return <Megaphone className={cls} aria-hidden="true" />;
}

export function NoticeModalCard({
  notice,
  onClose,
}: {
  notice: Pick<CampusNoticeRow, "title" | "body" | "noticeType" | "audience" | "startsOn">;
  onClose: () => void;
}) {
  const { tx } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const meta = NOTICE_TYPE_META[notice.noticeType] ?? NOTICE_TYPE_META.general;

  const audienceText = (a: NoticeAudience) =>
    a === "students"
      ? tx("विद्यार्थीका लागि", "For students")
      : a === "department"
        ? tx("विभागका लागि", "For department")
        : tx("सबैका लागि", "For everyone");

  const modal = (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-slate-900">
        {/* Dynamic colored header */}
        <div className={`relative bg-gradient-to-r ${meta.headerGradient} px-6 py-7 text-white sm:px-8`}>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx("बन्द गर्नुहोस्", "Close")}
            className="absolute right-4 top-4 rounded-full p-1.5 text-white/85 transition hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 ring-1 ring-white/30 backdrop-blur">
              <NoticeIcon type={notice.noticeType} />
            </div>
            <span className="rounded-full bg-white/20 px-4 py-1 text-xs font-semibold tracking-wide text-white ring-1 ring-white/30">
              {tx(meta.ne, meta.en)}
            </span>
          </div>

          <h2 className="mt-5 text-2xl font-bold leading-snug sm:text-3xl">{notice.title}</h2>
        </div>

        {/* Clean body */}
        <div className="space-y-5 px-6 py-6 sm:px-8">
          <div className="max-h-[45vh] overflow-y-auto whitespace-pre-line text-base leading-relaxed text-slate-800 dark:text-slate-200">
            {notice.body}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {notice.audience === "students" ? (
                <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
              ) : notice.audience === "department" ? (
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {audienceText(notice.audience)}
            </span>
            <span>{displayDate(notice.startsOn, datePref)}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {tx("बुझें / बन्द गर्नुहोस्", "Got it / Close")}
          </button>
        </div>
      </div>
    </div>
  );
  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}

/** Global auto-popup listener mounted inside Shell.tsx */
export default function GlobalNoticePopup() {
  const userId = useAuthStore((s) => s.session?.user.id ?? "");
  const memberships = useAuthStore((s) => selectCurrentMemberships(s));
  const { rows } = useCampusNotices();
  const [active, setActive] = useState<CampusNoticeRow | null>(null);

  useEffect(() => {
    if (!userId || !rows.length) return;
    const today = todayIso();
    const myDepts = new Set(memberships.map((m) => m.departmentId).filter(Boolean) as string[]);
    const isStudentOnly = memberships.length > 0 && memberships.every((m) => m.role === "student");

    const next = rows.find((n) => {
      if (!n.isActive) return false;
      if (n.startsOn > today) return false;
      if (n.endsOn && n.endsOn < today) return false;
      if (n.audience === "students" && !isStudentOnly) return false;
      if (n.audience === "department" && n.targetDepartmentId && !myDepts.has(n.targetDepartmentId)) return false;

      if (n.frequency === "always") {
        return sessionStorage.getItem(`sd_notice_session_${userId}_${n.id}`) !== "1";
      }
      if (n.frequency === "daily") {
        return localStorage.getItem(`sd_notice_daily_${userId}_${n.id}`) !== today;
      }
      return localStorage.getItem(`sd_notice_once_${userId}_${n.id}`) !== "1";
    });

    if (next) setActive(next);
  }, [rows, userId, memberships]);

  if (!active) return null;

  const dismiss = () => {
    const today = todayIso();
    if (active.frequency === "always") {
      sessionStorage.setItem(`sd_notice_session_${userId}_${active.id}`, "1");
    } else if (active.frequency === "daily") {
      localStorage.setItem(`sd_notice_daily_${userId}_${active.id}`, today);
    } else {
      localStorage.setItem(`sd_notice_once_${userId}_${active.id}`, "1");
    }
    setActive(null);
  };

  return <NoticeModalCard notice={active} onClose={dismiss} />;
}
