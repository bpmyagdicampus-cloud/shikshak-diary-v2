import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UserCog, KeyRound, LogOut, ChevronDown, X, MessageCircle } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";
import { clearAllDrafts } from "../../hooks/useDraft";
import { useDirectMessages } from "../../hooks/useDirectMessages";
import Account from "../../pages/Account";
import ChangePasswordForm from "./ChangePasswordForm";
import MessagesModal from "../messages/MessagesModal";

/**
 * माथिको दायाँ कुनाको प्रोफाइल मेनु (भिडियोको जस्तै सफा छुट्टाछुट्टै सबमेनु):
 * - Messages (लाइभ हरियो ब्लिंकिङ संकेत सहित)
 * - Edit Profile (छुट्टै मोडल)
 * - Change Password (छुट्टै आकर्षक मोडल)
 * - Log out
 */

type Modal = "account" | "password" | "messages" | null;

export default function ProfileMenu() {
  const { tx } = useT();
  const { profile, can, signOut } = useAuth();
  const dm = useDirectMessages();
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const name = profile?.full_name || profile?.email || "";
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "U";
  const role = can.superAdmin
    ? tx("सुपर एडमिन", "Super Admin")
    : can.campusAdmin
      ? tx("एडमिन", "Admin")
      : can.deptHead
        ? tx("विभाग प्रमुख (HOD)", "Head of Department (HOD)")
        : can.student
          ? tx("विद्यार्थी", "Student")
          : tx("शिक्षक", "Teacher");
  const hour = new Date().getHours();
  const greeting =
    hour < 12
      ? tx("शुभ प्रभात", "Good morning")
      : hour < 17
        ? tx("शुभ दिन", "Good afternoon")
        : tx("शुभ सन्ध्या", "Good evening");

  const onlineOthers = dm.users.filter((u) => dm.onlineIds.has(u.id)).length;

  const Avatar = ({ size }: { size: string }) =>
    profile?.avatar_url ? (
      <img src={profile.avatar_url} alt="" className={`${size} rounded-full object-cover`} />
    ) : (
      <span
        className={`${size} flex items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200`}
      >
        {initials}
      </span>
    );

  const itemCls =
    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`relative flex items-center gap-2 rounded-xl border py-1 pl-1 pr-2 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 ${
          dm.unreadCount > 0
            ? "border-emerald-400 bg-emerald-50/40 dark:border-emerald-500/70 dark:bg-emerald-950/30"
            : "border-slate-200 dark:border-slate-700"
        }`}
      >
        <div className="relative shrink-0">
          <Avatar size="h-8 w-8 sm:h-9 sm:w-9" />
          {/* म्यासेज आयो भने प्रोफाइलमै हरियो संकेत ब्लिंक गर्ने */}
          {dm.unreadCount > 0 && (
            <span
              title={tx(`${dm.unreadCount} नयाँ म्यासेज`, `${dm.unreadCount} unread message(s)`)}
              className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center"
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-85" />
              <span className="relative inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[9.5px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-900">
                {dm.unreadCount > 9 ? "9+" : dm.unreadCount}
              </span>
            </span>
          )}
        </div>
        <span className="hidden text-left md:block">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
            {greeting}
          </span>
          <span className="block max-w-[9rem] truncate text-sm font-semibold leading-tight">{name}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="menu"
          className="fixed left-3 right-3 top-16 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-14 sm:w-72 dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <Avatar size="h-12 w-12" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-indigo-600 dark:text-indigo-300">{role}</p>
              <p className="truncate text-xs text-slate-500">{profile?.email}</p>
            </div>
          </div>

          <div className="space-y-0.5 p-2">
            <button
              type="button"
              role="menuitem"
              className={`${itemCls} justify-between`}
              onClick={() => {
                setOpen(false);
                dm.reload();
                setModal("messages");
              }}
            >
              <span className="inline-flex items-center gap-3">
                <span className="relative">
                  <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  {dm.unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 h-2 w-2 animate-ping rounded-full bg-emerald-500" />
                  )}
                </span>
                <span className="font-medium">{tx("म्यासेजहरू", "Messages")}</span>
              </span>
              {dm.unreadCount > 0 ? (
                <span className="inline-flex items-center rounded-full bg-emerald-500 px-2 py-0.5 text-[10.5px] font-bold text-white">
                  {dm.unreadCount}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  {onlineOthers}
                </span>
              )}
            </button>

            <button
              type="button"
              role="menuitem"
              className={itemCls}
              onClick={() => {
                setOpen(false);
                setModal("account");
              }}
            >
              <UserCog className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              {tx("प्रोफाइल सम्पादन", "Edit Profile")}
            </button>

            <button
              type="button"
              role="menuitem"
              className={itemCls}
              onClick={() => {
                setOpen(false);
                setModal("password");
              }}
            >
              <KeyRound className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              {tx("पासवर्ड परिवर्तन", "Change Password")}
            </button>
          </div>

          <div className="border-t border-slate-200 p-2 dark:border-slate-800">
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              onClick={() => {
                clearAllDrafts(profile?.id);
                void signOut();
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {tx("बाहिर निस्कनुहोस्", "Log Out")}
            </button>
          </div>
        </div>
      )}

      {/* छुट्टै Edit Profile मोडल */}
      {modal === "account" &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-[1px] sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={tx("प्रोफाइल सम्पादन", "Edit Profile")}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModal(null);
            }}
          >
            <div className="w-full max-w-2xl rounded-2xl bg-slate-50 shadow-2xl dark:bg-slate-950">
              <div className="flex items-center justify-between gap-3 rounded-t-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold">{tx("मेरो प्रोफाइल", "My Profile")}</p>
                  <p className="truncate text-xs text-indigo-100">
                    {tx("फोटो, नाम र व्यक्तिगत विवरण अद्यावधिक गर्नुहोस्", "Update your photo, name and contact details")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/15"
                  aria-label={tx("बन्द गर्नुहोस्", "Close")}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="p-4 sm:p-5">
                <Account startInEdit onClose={() => setModal(null)} />
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* छुट्टै Change Password मोडल */}
      {modal === "password" &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-slate-950/50 p-3 backdrop-blur-[1px] sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={tx("पासवर्ड परिवर्तन", "Change Password")}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModal(null);
            }}
          >
            <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-end px-3 pt-3">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label={tx("बन्द गर्नुहोस्", "Close")}
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="px-5 pb-6 pt-0">
                <ChangePasswordForm onCancel={() => setModal(null)} />
              </div>
            </div>
          </div>,
          document.body
        )}

      <MessagesModal
        open={modal === "messages"}
        onClose={() => setModal(null)}
        userId={dm.userId}
        users={dm.users}
        messages={dm.messages}
        onlineIds={dm.onlineIds}
        unreadByPeer={dm.unreadByPeer}
        lastByPeer={dm.lastByPeer}
        tableMissing={dm.tableMissing}
        onSend={dm.sendMessage}
        onMarkRead={dm.markThreadRead}
      />
    </div>
  );
}
