import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UserCog, LogOut, ChevronDown, X } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";
import { clearAllDrafts } from "../../hooks/useDraft";
import Account from "../../pages/Account";

/** माथिको दायाँ कुनाको प्रोफाइल मेनु: फोटो, नाम, भूमिका, इमेल; र सबै कार्य (लग आउट सहित) भित्र */

type Modal = "account" | null;

export default function ProfileMenu() {
  const { tx } = useT();
  const { profile, can, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const name = profile?.full_name || profile?.email || "";
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "U";
  const role = can.superAdmin ? tx("सुपर एडमिन", "Super Admin") : can.campusAdmin ? tx("एडमिन", "Admin") : can.deptHead ? tx("विभाग प्रमुख (HOD)", "Head of Department (HOD)") : tx("शिक्षक", "Teacher");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? tx("शुभ प्रभात", "Good morning") : hour < 17 ? tx("शुभ दिन", "Good afternoon") : tx("शुभ सन्ध्या", "Good evening");

  const Avatar = ({ size }: { size: string }) =>
    profile?.avatar_url ? <img src={profile.avatar_url} alt="" className={`${size} rounded-full object-cover`} /> : <span className={`${size} flex items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200`}>{initials}</span>;

  const itemCls = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800";

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" className="flex items-center gap-2.5 rounded-xl border border-slate-200 py-1 pl-1 pr-2.5 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
        <Avatar size="h-9 w-9" />
        <span className="hidden text-left md:block">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">{greeting}</span>
          <span className="block max-w-[9rem] truncate text-sm font-semibold leading-tight">{name}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-14 z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
            <Avatar size="h-14 w-14" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-indigo-600 dark:text-indigo-300">{role}</p>
              <p className="truncate text-xs text-slate-500">{profile?.email}</p>
            </div>
          </div>
          <div className="p-2">
            <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); setModal("account"); }}><UserCog className="h-4 w-4 text-indigo-600" aria-hidden="true" />{tx("प्रोफाइल सम्पादन (पासवर्ड सहित)", "Edit profile (incl. password)")}</button>
          </div>
          <div className="border-t border-slate-200 p-2 dark:border-slate-800">
            <button type="button" role="menuitem" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" onClick={() => { clearAllDrafts(profile?.id); void signOut(); }}>
              <LogOut className="h-4 w-4" aria-hidden="true" />{tx("बाहिर निस्कनुहोस्", "Log out")}
            </button>
          </div>
        </div>
      )}

      {modal === "account" && createPortal(
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={tx("मेरो खाता", "My account")} onMouseDown={(e) => { if (e.target === e.currentTarget) setModal(null); }}>
          <div className="w-full max-w-3xl rounded-2xl bg-slate-50 shadow-2xl dark:bg-slate-950">
            <div className="flex items-center justify-between gap-3 rounded-t-2xl bg-indigo-600 px-5 py-4 text-white">
              <div className="min-w-0"><p className="truncate text-base font-semibold">{tx("मेरो खाता", "My account")}</p><p className="truncate text-xs text-indigo-100">{tx("प्रोफाइल, फोटो, व्यक्तिगत विवरण र पासवर्ड", "Profile, photo, personal details and password")}</p></div>
              <button type="button" onClick={() => setModal(null)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-white/15" aria-label={tx("बन्द गर्नुहोस्", "Close")}><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
            <div className="p-4 sm:p-6"><Account /></div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
