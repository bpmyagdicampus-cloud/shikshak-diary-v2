import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCircle2, Clock, RotateCcw } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { toNepaliDigits } from "../../lib/dates";

interface SubNotifRow {
  id: string;
  teacher_user_id: string;
  kind: string;
  period_key: string;
  status: "submitted" | "approved" | "returned";
  response_note: string | null;
  submitted_at: string;
  responded_at: string | null;
  snapshot: Record<string, unknown> | null;
}

export default function NotificationBell() {
  const { tx, lang } = useT();
  const { can } = useAuth();
  const navigate = useNavigate();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? "");
  const isReviewer = can.superAdmin || can.campusAdmin || can.deptHead;

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<SubNotifRow[]>([]);
  const [seenAt, setSeenAt] = useState<string>(() => {
    try {
      return localStorage.getItem(`sd_notif_seen_${userId}`) ?? "";
    } catch {
      return "";
    }
  });
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; right: number; left?: number }>({ top: 56, right: 12 });

  const load = useCallback(async () => {
    if (!orgId || !userId) return;
    const res = await supabase
      .from("report_submissions")
      .select("id,teacher_user_id,kind,period_key,status,response_note,submitted_at,responded_at,snapshot")
      .eq("org_id", orgId)
      .order("submitted_at", { ascending: false })
      .limit(20);
    const rows = asRows<SubNotifRow>(res.data);
    const filtered = rows.filter((r) => {
      if (isReviewer && r.status === "submitted" && r.teacher_user_id !== userId) return true;
      if (r.teacher_user_id === userId && (r.status === "approved" || r.status === "returned")) return true;
      return false;
    });
    setItems(filtered.slice(0, 10));
  }, [orgId, userId, isReviewer]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { void load(); }, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const el = btnRef.current;
    if (el) {
      const r = el.getBoundingClientRect();
      if (window.innerWidth < 640) {
        setPos({ top: r.bottom + 8, left: 12, right: 12 });
      } else {
        const panelW = 352;
        const rawRight = Math.max(12, window.innerWidth - r.right);
        const safeRight = Math.min(rawRight, Math.max(12, window.innerWidth - panelW - 12));
        setPos({ top: r.bottom + 8, right: safeRight });
      }
    }
    const onOutside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  const itemTime = (r: SubNotifRow) => r.responded_at || r.submitted_at;
  const unreadCount = items.filter((r) => !seenAt || itemTime(r) > seenAt).length;

  const markAllRead = () => {
    const now = new Date().toISOString();
    setSeenAt(now);
    try { localStorage.setItem(`sd_notif_seen_${userId}`, now); } catch { /* ignore */ }
  };

  const kindText = (k: string) =>
    k === "monthly" ? tx("मासिक प्रतिवेदन", "Monthly report")
      : k === "daily" ? tx("दैनिक प्रतिवेदन", "Daily report")
        : tx("वार्षिक योजना", "Annual plan");

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => { setOpen((v) => !v); if (!open) void load(); }}
        aria-label={tx("सूचनाहरू", "Notifications")}
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[16px] animate-pulse items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none text-white">
            {lang === "ne" ? toNepaliDigits(unreadCount) : unreadCount}
          </span>
        )}
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={panelRef}
          role="dialog"
          aria-label={tx("सूचनाहरू", "Notifications")}
          style={{ position: "fixed", top: pos.top, right: pos.right, ...(pos.left !== undefined ? { left: pos.left } : {}), zIndex: 9999 }}
          className="sm:w-[22rem] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {tx("प्रतिवेदन सूचनाहरू", "Report notifications")}
            </h3>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} className="text-xs font-medium text-brand hover:underline">
                {tx("सबै पढियो", "Mark all read")}
              </button>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {items.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {tx("कुनै नयाँ प्रतिवेदन सूचना छैन।", "No report notifications yet.")}
              </p>
            ) : (
              items.map((r) => {
                const isNew = !seenAt || itemTime(r) > seenAt;
                const teacher = String(r.snapshot?.teacher_name ?? "");
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      markAllRead();
                      setOpen(false);
                      navigate("/reports");
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800 ${
                      isNew ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">
                      {r.status === "approved" && <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />}
                      {r.status === "returned" && <RotateCcw className="h-4 w-4 text-rose-600" aria-hidden="true" />}
                      {r.status === "submitted" && <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {kindText(r.kind)} · {r.period_key}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        {r.status === "submitted"
                          ? tx(`${teacher || "शिक्षक"} ले प्रतिवेदन पेश गर्नुभयो`, `${teacher || "A teacher"} submitted a report`)
                          : r.status === "approved"
                            ? tx("तपाईंको प्रतिवेदन स्वीकृत भयो", "Your report was approved")
                            : tx("तपाईंको प्रतिवेदन फिर्ता गरियो", "Your report was returned")}
                      </p>
                      {r.response_note && (
                        <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {r.response_note}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
