import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import {
  Pencil,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  GraduationCap,
  CalendarDays,
  Camera,
  Trash2,
  X,
  Save,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { resizeImage } from "../lib/images";
import { displayDate } from "../lib/dates";
import BsDateInput from "../components/common/BsDateInput";
import ChangePasswordForm from "../components/profile/ChangePasswordForm";

interface AccountProps {
  /** प्रोफाइल मेनुबाट सिधै सम्पादन फारम खोल्ने हो भने true */
  startInEdit?: boolean;
  /** सेभ वा रद्द पछि मोडल बन्द गर्न */
  onClose?: () => void;
}

/**
 * मेरो खाता:
 * - डिफल्टमा आकर्षक Read-only प्रोफाइल कार्ड
 * - Edit मा क्लिक गरेपछि मात्र Edit फाराम खुल्ने
 * - पासवर्ड परिवर्तन छुट्टै मोड / #password ट्याबमा
 */
export default function Account({ startInEdit = false, onClose }: AccountProps = {}) {
  const { tx } = useT();
  const location = useLocation();
  const { profile, reload } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const isPasswordRoute = !startInEdit && location.hash === "#password";

  const [editing, setEditing] = useState(startInEdit);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [designation, setDesignation] = useState("");
  const [qualification, setQualification] = useState("");
  const [joined, setJoined] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);
  const [roleLine, setRoleLine] = useState("");

  useEffect(() => {
    setEditing(startInEdit);
  }, [startInEdit]);

  useEffect(() => {
    if (!profile) return;
    supabase
      .from("profiles")
      .select("full_name,phone,address,designation,qualification,joined_on,avatar_url")
      .eq("id", profile.id)
      .maybeSingle()
      .then(({ data }) => {
        const d = data as {
          full_name: string;
          phone: string | null;
          address: string | null;
          designation: string | null;
          qualification: string | null;
          joined_on: string | null;
          avatar_url: string | null;
        } | null;
        if (!d) return;
        setFullName(d.full_name ?? "");
        setPhone(d.phone ?? "");
        setAddress(d.address ?? "");
        setDesignation(d.designation ?? "");
        setQualification(d.qualification ?? "");
        setJoined(d.joined_on ?? "");
        setAvatar(d.avatar_url);
      });
  }, [profile]);

  useEffect(() => {
    if (!orgId || !profile) return;
    supabase
      .from("memberships")
      .select("role")
      .eq("user_id", profile.id)
      .eq("org_id", orgId)
      .eq("is_active", true)
      .then(({ data }) => {
        const rows = (data ?? []) as { role: string }[];
        const label = (r: string) =>
          r === "admin"
            ? tx("क्याम्पस एडमिन", "Campus Admin")
            : r === "department_head"
              ? tx("विभागीय प्रमुख", "Head of Department")
              : r === "student"
                ? tx("विद्यार्थी", "Student")
                : tx("शिक्षक", "Teacher");
        setRoleLine(rows.map((r) => label(r.role)).join(", "));
      });
  }, [orgId, profile, tx]);

  const saveDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!fullName.trim()) return toast.error(tx("नाम लेख्नुहोस्।", "Enter your name."));
    setSavingDetails(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: fullName.trim(),
        phone: phone.trim() || null,
        address: address.trim(),
        designation: designation.trim(),
        qualification: qualification.trim(),
        joined_on: joined || null,
      })
      .eq("id", profile.id);
    setSavingDetails(false);
    if (error) return toast.error(error.message);
    toast.success(tx("प्रोफाइल विवरण सेभ भयो", "Profile details saved"));
    await reload();
    if (onClose) onClose();
    else setEditing(false);
  };

  const onPhoto = async (file: File) => {
    if (!profile) return;
    try {
      const data = await resizeImage(file, 256);
      const { error } = await supabase.from("profiles").update({ avatar_url: data }).eq("id", profile.id);
      if (error) return toast.error(error.message);
      setAvatar(data);
      toast.success(tx("फोटो सेभ भयो", "Photo saved"));
      await reload();
    } catch {
      toast.error(tx("फोटो पढ्न सकिएन।", "Could not read the photo."));
    }
  };

  const removePhoto = async () => {
    if (!profile) return;
    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", profile.id);
    if (error) return toast.error(error.message);
    setAvatar(null);
    await reload();
  };

  const initials =
    (fullName || profile?.email || "U")
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase() || "U";

  // #password बाट खोल्दा केवल पासवर्ड परिवर्तन फाराम मात्र देखाउने
  if (isPasswordRoute) {
    return (
      <div className="mx-auto max-w-md py-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <ChangePasswordForm />
        </div>
      </div>
    );
  }

  // EDIT मोड: केवल "Edit" क्लिक गरेपछि मात्र वा प्रोफाइल मेनुको "Edit Profile" बाट
  if (editing) {
    return (
      <form onSubmit={saveDetails} className="mx-auto max-w-2xl space-y-5">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 text-center dark:border-slate-800 dark:bg-slate-800/40">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {tx("प्रोफाइल फोटो", "Profile Photo")}
            </p>
            <div className="mt-3 flex flex-col items-center gap-2.5">
              <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-indigo-50 shadow-md ring-1 ring-slate-200 dark:border-slate-800 dark:bg-indigo-950 dark:ring-slate-700">
                {avatar ? (
                  <img src={avatar} alt={fullName} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-indigo-700 dark:text-indigo-200">
                    {initials}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="btn-ghost min-h-[34px] h-8 cursor-pointer px-3 text-xs">
                  <Camera className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  {tx("फोटो छान्नुहोस्", "Upload Photo")}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void onPhoto(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                {avatar && (
                  <button
                    type="button"
                    onClick={() => void removePhoto()}
                    className="btn-ghost min-h-[34px] h-8 px-3 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("हटाउनुहोस्", "Remove")}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tx("पूरा नाम *", "Full Name *")}
              </span>
              <input className="field text-sm" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tx("फोन नम्बर", "Contact Number")}
              </span>
              <input className="field text-sm" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tx("इमेल (प्रशासकबाट मात्र बदलिन मिल्छ)", "Email (Admin managed)")}
              </span>
              <input className="field bg-slate-50 text-sm text-slate-500 dark:bg-slate-800/60" value={profile?.email ?? ""} disabled />
            </label>

            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tx("ठेगाना", "Address")}
              </span>
              <input className="field text-sm" value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tx("पद", "Designation")}
              </span>
              <input className="field text-sm" value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {tx("योग्यता", "Qualification")}
              </span>
              <input className="field text-sm" value={qualification} onChange={(e) => setQualification(e.target.value)} />
            </label>

            <div className="sm:col-span-2">
              <BsDateInput label={tx("नियुक्ति मिति", "Joined On")} optional value={joined} onChange={setJoined} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
            <button
              type="button"
              onClick={() => (onClose ? onClose() : setEditing(false))}
              className="btn-ghost min-h-[38px] h-9 px-4 text-xs"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("रद्द गर्नुहोस्", "Cancel")}
            </button>
            <button type="submit" disabled={savingDetails} className="btn min-h-[38px] h-9 px-5 text-xs">
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {savingDetails ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save Profile")}
            </button>
          </div>
        </div>
      </form>
    );
  }

  // READ-ONLY VIEW मोड: साइड मेनुबाट Profile खोल्दा आकर्षक कार्ड देखिने (Edit क्लिक गरेपछि मात्र सम्पादन)
  const infoItems = [
    { icon: Mail, label: tx("इमेल", "Email"), value: profile?.email || "—" },
    { icon: Phone, label: tx("सम्पर्क नम्बर", "Phone"), value: phone || "—" },
    { icon: MapPin, label: tx("ठेगाना", "Address"), value: address || "—" },
    { icon: Briefcase, label: tx("पद", "Designation"), value: designation || "—" },
    { icon: GraduationCap, label: tx("योग्यता", "Qualification"), value: qualification || "—" },
    {
      icon: CalendarDays,
      label: tx("नियुक्ति मिति", "Joined On"),
      value: joined ? displayDate(joined, datePref) : "—",
    },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* शीर्ष ग्रेडिएन्ट कभर */}
        <div className="bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 px-5 pb-6 pt-7 text-center text-white">
          <div className="mx-auto h-24 w-24 overflow-hidden rounded-full border-4 border-white/80 bg-white/20 shadow-lg">
            {avatar ? (
              <img src={avatar} alt={fullName} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-white">
                {initials}
              </div>
            )}
          </div>
          <h1 className="mt-3 text-xl font-bold leading-tight">{fullName || profile?.email}</h1>
          {roleLine && (
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {roleLine}
            </span>
          )}
        </div>

        {/* व्यक्तिगत जानकारी कार्ड */}
        <div className="divide-y divide-slate-100 p-4 dark:divide-slate-800 sm:p-5">
          {infoItems.map((it) => {
            const Icon = it.icon;
            return (
              <div key={it.label} className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{it.label}</p>
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{it.value}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* कार्य बटन: Edit मा क्लिक गरेपछि मात्र सम्पादन फाराम खुल्ने */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <a href="#password" className="btn-ghost min-h-[38px] h-9 px-3.5 text-xs">
            <KeyRound className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("पासवर्ड परिवर्तन", "Change Password")}
          </a>
          <button type="button" onClick={() => setEditing(true)} className="btn min-h-[38px] h-9 px-4 text-xs">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("सम्पादन गर्नुहोस्", "Edit Profile")}
          </button>
        </div>
      </div>
    </div>
  );
}
