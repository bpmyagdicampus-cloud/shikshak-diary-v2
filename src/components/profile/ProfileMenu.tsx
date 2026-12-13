import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { KeyRound, Mail, UserCog, LogOut, ChevronDown } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";
import { ChangePasswordModal, ChangeEmailModal, EditProfileModal } from "./ProfileForms";

/** माथिको दायाँ कुनाको प्रोफाइल मेनु: फोटो, नाम, भूमिका, इमेल; र सबै कार्य (लग आउट सहित) भित्र */

type Modal = "password" | "email" | "profile" | null;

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
            <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); setModal("password"); }}><KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />{tx("पासवर्ड परिवर्तन", "Change password")}</button>
            <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); setModal("email"); }}><Mail className="h-4 w-4 text-indigo-600" aria-hidden="true" />{tx("इमेल परिवर्तन", "Change email")}</button>
            <button type="button" role="menuitem" className={itemCls} onClick={() => { setOpen(false); setModal("profile"); }}><UserCog className="h-4 w-4 text-indigo-600" aria-hidden="true" />{tx("प्रोफाइल सम्पादन", "Edit profile")}</button>
          </div>
          <div className="border-t border-slate-200 p-2 dark:border-slate-800">
            <button type="button" role="menuitem" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />{tx("बाहिर निस्कनुहोस्", "Log out")}
            </button>
          </div>
        </div>
      )}

      {modal && createPortal(
        <>
          {modal === "password" && <ChangePasswordModal onClose={() => setModal(null)} />}
          {modal === "email" && <ChangeEmailModal onClose={() => setModal(null)} />}
          {modal === "profile" && <EditProfileModal onClose={() => setModal(null)} />}
        </>,
        document.body
      )}
    </div>
  );
}
