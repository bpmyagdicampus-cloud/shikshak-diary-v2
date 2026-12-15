import { useEffect, useMemo, useState } from "react";
import { selectActiveNotices } from "@/lib/data/notices";
import { useCloud } from "@/lib/cloud";
import * as C from "@/lib/campus";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export type NoticeType = "general" | "urgent" | "holiday";
/** Who sees the notice: everyone, people of chosen department(s), or student (class representative) accounts. */
export type NoticeAudience = "all" | "department" | "students";
/** How often a person sees the notice: once only, once a day, or every time the app is opened / refreshed. */
export type NoticeRepeat = "once" | "daily" | "always";

export type PopupNotice = {
  id: string;
  title: string;
  content: string;
  notice_type: NoticeType;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  /** missing on notices written before docs/popup_notices_audience.sql was run: treated as "all" */
  audience?: NoticeAudience | null;
  department_ids?: string[] | null;
  /** missing on older notices: treated as "once" */
  show_mode?: NoticeRepeat | null;
};

export const NOTICE_META: Record<
  NoticeType,
  { label: string; icon: string; badge: string; bar: string; grad: string }
> = {
  general: {
    label: "सामान्य सूचना",
    icon: "📢",
    badge: "bg-primary/10 text-primary border-primary/30",
    bar: "border-primary/40",
    grad: "from-indigo-600 via-violet-600 to-fuchsia-600",
  },
  urgent: {
    label: "जरुरी सूचना",
    icon: "🚨",
    badge: "bg-destructive/10 text-destructive border-destructive/40",
    bar: "border-destructive/50",
    grad: "from-red-600 via-rose-600 to-orange-500",
  },
  holiday: {
    label: "बिदा सम्बन्धी",
    icon: "🏖️",
    badge: "bg-emerald-500/10 text-emerald-700 border-emerald-500/40 dark:text-emerald-300",
    bar: "border-emerald-500/50",
    grad: "from-emerald-600 via-teal-600 to-sky-600",
  },
};

export const noticeMeta = (t: string) => NOTICE_META[(t as NoticeType) in NOTICE_META ? (t as NoticeType) : "general"];

export const AUDIENCE_META: Record<NoticeAudience, { label: string; icon: string }> = {
  all: { label: "सबैका लागि", icon: "👥" },
  department: { label: "निश्चित विभागका लागि", icon: "🏢" },
  students: { label: "विद्यार्थीका लागि", icon: "🎓" },
};

export const REPEAT_META: Record<NoticeRepeat, { label: string; icon: string; hint: string }> = {
  once: { label: "एक पटक मात्र", icon: "☑️", hint: "बन्द गरेपछि फेरि देखिँदैन" },
  daily: { label: "दिनमा एक पटक", icon: "📅", hint: "बन्द गरे पनि भोलिपल्ट फेरि देखिन्छ" },
  always: { label: "हरेक पटक (एप खोल्दा/रिफ्रेस गर्दा)", icon: "🔔", hint: "एडमिनले निष्क्रिय नगरेसम्म हरेक पटक देखिन्छ" },
};

/** Short text saying who a notice is for, e.g. "🏢 विभाग: Management, Education". */
export function audienceText(
  n: { audience?: NoticeAudience | null; department_ids?: string[] | null },
  departments: { id: string; name: string }[] = [],
): string {
  const a: NoticeAudience = n.audience && n.audience in AUDIENCE_META ? n.audience : "all";
  if (a === "department") {
    const names = (n.department_ids ?? [])
      .map((id) => departments.find((d) => d.id === id)?.name)
      .filter(Boolean);
    return `${AUDIENCE_META.department.icon} विभाग: ${names.length ? names.join(", ") : "छानिएका विभाग"}`;
  }
  return `${AUDIENCE_META[a].icon} ${AUDIENCE_META[a].label}`;
}

const legacyKey = (id: string) => `dismissed_notice_${id}`;
const key = (userId: string, id: string) => `dismissed_notice_${userId}_${id}`;
const dayKey = (userId: string, id: string) => `dismissed_day_${userId}_${id}`;
/** Today's date on this device (local time), e.g. 2026-12-15. */
const localDay = () => new Date().toLocaleDateString("en-CA");

/** Notices closed since this page was opened. A refresh empties it, which is what brings "every time" notices back. */
const closedThisVisit = new Set<string>();
/** After this long away from the app, "every time" notices are shown again on return. */
const LONG_AWAY_MS = 30 * 60 * 1000;
/** How often an open app checks for new notices. */
const POLL_MS = 5 * 60 * 1000;

function wasDismissed(userId: string, n: PopupNotice) {
  const mode = n.show_mode ?? "once";
  if (mode === "always") return closedThisVisit.has(n.id);
  try {
    if (mode === "daily") return closedThisVisit.has(n.id) || localStorage.getItem(dayKey(userId, n.id)) === localDay();
    return localStorage.getItem(key(userId, n.id)) === "1" || localStorage.getItem(legacyKey(n.id)) === "1";
  } catch {
    return closedThisVisit.has(n.id);
  }
}

function markDismissed(userId: string, n: PopupNotice) {
  const mode = n.show_mode ?? "once";
  closedThisVisit.add(n.id);
  if (mode === "always") return;
  try {
    if (mode === "daily") localStorage.setItem(dayKey(userId, n.id), localDay());
    else localStorage.setItem(key(userId, n.id), "1");
  } catch {
    /* storage unavailable: closed for this visit only */
  }
}

type ViewerContext = {
  userId: string;
  roles: string[];
  dept: string;
  departments: { id: string; name: string }[];
  heads: { user_id: string; department_id: string }[];
};

/** True when this signed-in person is one of the notice's intended readers. */
function visibleTo(n: PopupNotice, v: ViewerContext): boolean {
  const a = n.audience ?? "all";
  if (a === "students") return v.roles.includes("student");
  if (a === "department") {
    const ids = n.department_ids ?? [];
    if (!ids.length) return false;
    const mine = v.dept.trim().toLowerCase();
    const byProfile = !!mine && v.departments.some((d) => ids.includes(d.id) && d.name.trim().toLowerCase() === mine);
    const asHead = v.heads.some((h) => h.user_id === v.userId && ids.includes(h.department_id));
    return byProfile || asHead;
  }
  return true;
}

/** The notice card itself (also used for the admin's preview). */
export function NoticeDialog({
  notice,
  open,
  onClose,
  more = 0,
  audience,
}: {
  notice: Pick<PopupNotice, "title" | "content" | "notice_type"> & { created_at?: string };
  open: boolean;
  onClose: () => void;
  /** how many further notices are waiting after this one */
  more?: number;
  audience?: string;
}) {
  const meta = noticeMeta(notice.notice_type);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-hidden border-0 p-0 text-white shadow-2xl sm:max-w-lg sm:rounded-2xl">
        <div className={`relative overflow-hidden bg-gradient-to-br ${meta.grad} px-6 pb-6 pt-7`}>
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-12 size-44 rounded-full bg-white/15 blur-2xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-16 -left-10 size-40 rounded-full bg-white/10 blur-2xl" />
          <DialogHeader className="relative text-left">
            <div className="flex items-center gap-3 pr-6">
              <span
                aria-hidden="true"
                className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/20 text-3xl shadow-inner ring-1 ring-white/40"
              >
                {meta.icon}
              </span>
              <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold tracking-wide ring-1 ring-white/30">
                {meta.label}
              </span>
            </div>
            <DialogTitle className="mt-3 break-words text-2xl font-extrabold leading-snug text-white">
              {notice.title}
            </DialogTitle>
            <DialogDescription className="sr-only">पप-अप सूचना · Popup notice</DialogDescription>
          </DialogHeader>
        </div>

        <div className="max-h-[45vh] overflow-y-auto bg-background px-6 py-5 text-foreground">
          <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{notice.content}</div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {audience && (
              <span className="rounded-full border border-border bg-muted/60 px-2.5 py-0.5 font-semibold">{audience}</span>
            )}
            {notice.created_at && <span>{new Date(notice.created_at).toLocaleDateString()}</span>}
            {more > 0 && <span className="font-semibold text-primary">+ {more} थप सूचना बाँकी</span>}
          </div>
        </div>

        <DialogFooter className="bg-background px-6 pb-5 pt-1">
          <button type="button" className="btn w-full" onClick={onClose} autoFocus>
            {more > 0 ? "बुझें · अर्को सूचना →" : "बुझें / बन्द गर्नुहोस्"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Shown in the middle of the screen only AFTER sign-in, and only for notices meant for this person
 * (everyone, the person's department, or students). Newest first; each is shown once per person on a device.
 */
export function GlobalNoticeModal() {
  const cl = useCloud();
  const lk = C.useLookup();
  const [list, setList] = useState<PopupNotice[]>([]);
  const [tick, setTick] = useState(0);
  const userId = cl.status === "ready" ? cl.userId : null;

  // Load when the person signs in, again whenever they come back to the app, and every few minutes while it
  // stays open, so a phone that is never refreshed still gets new notices.
  useEffect(() => {
    if (!userId) {
      setList([]);
      return;
    }
    let cancelled = false;
    let hiddenAt = 0;
    const load = async () => {
      try {
        const { data, error } = await selectActiveNotices();
        if (cancelled || error) return;
        setList((data ?? []) as PopupNotice[]);
      } catch {
        // a notice must never break the app
      }
    };
    void load();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt && Date.now() - hiddenAt > LONG_AWAY_MS) {
        closedThisVisit.clear();
        setTick((t) => t + 1);
      }
      hiddenAt = 0;
      void load();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, [userId]);

  // wait until the department list has been tried, so a department notice is not skipped or shown late
  const lookupDone = lk.ready || lk.failed;

  const queue = useMemo(() => {
    if (!userId || !lookupDone) return [];
    const viewer: ViewerContext = {
      userId,
      roles: cl.roles,
      dept: cl.me?.dept ?? "",
      departments: lk.departments,
      heads: lk.heads,
    };
    return list.filter((n) => visibleTo(n, viewer) && !wasDismissed(userId, n));
    // `tick` makes the list re-filter after a notice is closed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, userId, lookupDone, lk.departments, lk.heads, cl.roles, cl.me?.dept, tick]);

  const current = queue[0];
  if (!userId || !current) return null;

  const close = () => {
    markDismissed(userId, current);
    setTick((t) => t + 1);
  };

  return (
    <NoticeDialog
      key={current.id}
      notice={current}
      open
      onClose={close}
      more={queue.length - 1}
      audience={audienceText(current, lk.departments)}
    />
  );
}
