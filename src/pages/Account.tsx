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
  Droplets,
  User,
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

interface StudentProfileDb {
  id: string;
  student_code: string;
  reg_no: string | null;
  full_name: string;
  roll_no: string | null;
  gender: string | null;
  dob_bs: string | null;
  dob_ad: string | null;
  address: string | null;
  temp_address: string | null;
  phone: string | null;
  email: string | null;
  blood_group: string | null;
  father_name: string | null;
  mother_name: string | null;
  local_guardian_name: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  photo_data_url: string | null;
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/**
 * मेरो खाता:
 * - शिक्षक/एडमिन: सामान्य प्रोफाइल विवरण
 * - विद्यार्थी (v54): Add Student का मुख्य विवरण Read-only देखिने र केवल
 *   फोटो, फोन नम्बर, इमेल, अस्थायी ठेगाना, अभिभावकको फोन र ब्लड ग्रुप मात्र सम्पादन हुने
 */
export default function Account({ startInEdit = false, onClose }: AccountProps = {}) {
  const { tx } = useT();
  const location = useLocation();
  const { profile, can, reload } = useAuth();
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

  // विद्यार्थी विशेष राज्य
  const [student, setStudent] = useState<StudentProfileDb | null>(null);
  const [stuPhone, setStuPhone] = useState("");
  const [stuEmail, setStuEmail] = useState("");
  const [stuTempAddress, setStuTempAddress] = useState("");
  const [stuGuardianPhone, setStuGuardianPhone] = useState("");
  const [stuBloodGroup, setStuBloodGroup] = useState("");

  const isStudentOnly = can.student && !can.campusAdmin && !can.deptHead && !can.teacher && !can.superAdmin;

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
    if (!profile || !orgId || !can.student) {
      setStudent(null);
      return;
    }
    supabase
      .from("students")
      .select(
        "id,student_code,reg_no,full_name,roll_no,gender,dob_bs,dob_ad,address,temp_address,phone,email,blood_group,father_name,mother_name,local_guardian_name,guardian_name,guardian_phone,photo_data_url"
      )
      .eq("org_id", orgId)
      .eq("user_id", profile.id)
      .maybeSingle()
      .then(({ data }) => {
        const st = data as StudentProfileDb | null;
        setStudent(st);
        if (!st) return;
        setStuPhone(st.phone ?? "");
        setStuEmail(st.email ?? "");
        setStuTempAddress(st.temp_address ?? "");
        setStuGuardianPhone(st.guardian_phone ?? "");
        setStuBloodGroup(st.blood_group ?? "");
        if (st.photo_data_url) setAvatar(st.photo_data_url);
      });
  }, [profile, orgId, can.student]);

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

  const saveStudentDetails = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile || !student) return;
    setSavingDetails(true);
    const { error: stuErr } = await supabase
      .from("students")
      .update({
        phone: stuPhone.trim(),
        email: stuEmail.trim() || null,
        temp_address: stuTempAddress.trim() || null,
        guardian_phone: stuGuardianPhone.trim(),
        blood_group: stuBloodGroup.trim() || null,
      })
      .eq("id", student.id);
    if (!stuErr) {
      await supabase
        .from("profiles")
        .update({ phone: stuPhone.trim() || null })
        .eq("id", profile.id);
    }
    setSavingDetails(false);
    if (stuErr) return toast.error(stuErr.message);
    setStudent({
      ...student,
      phone: stuPhone.trim(),
      email: stuEmail.trim() || null,
      temp_address: stuTempAddress.trim() || null,
      guardian_phone: stuGuardianPhone.trim(),
      blood_group: stuBloodGroup.trim() || null,
    });
    toast.success(tx("तपाईंको प्रोफाइल विवरण सेभ भयो", "Your profile details have been saved"));
    await reload();
    if (onClose) onClose();
    else setEditing(false);
  };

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
      if (student) {
        await supabase.from("students").update({ photo_data_url: data }).eq("id", student.id);
        setStudent({ ...student, photo_data_url: data });
      }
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
    if (student) {
      await supabase.from("students").update({ photo_data_url: null }).eq("id", student.id);
      setStudent({ ...student, photo_data_url: null });
    }
    setAvatar(null);
    await reload();
  };

  const initials =
    ((student?.full_name || fullName || profile?.email || "U"))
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

  // विद्यार्थीको प्रोफाइल (Edit वा View दुवैमा मुख्य विवरण Read-only, ६ वटा फिल्ड मात्र Edit)
  if (isStudentOnly && student) {
    const readOnlyRows = [
      { label: tx("विद्यार्थी कोड", "Student ID"), value: student.student_code },
      { label: tx("कोड / दर्ता नं", "Code / Reg No."), value: student.reg_no || "—" },
      { label: tx("पूरा नाम", "Full Name"), value: student.full_name },
      { label: tx("रोल नं", "Roll No."), value: student.roll_no || "—" },
      { label: tx("लिङ्ग", "Gender"), value: student.gender || "—" },
      { label: tx("जन्म मिति (BS / AD)", "Date of Birth (BS / AD)"), value: [student.dob_bs, student.dob_ad].filter(Boolean).join(" / ") || "—" },
      { label: tx("स्थायी ठेगाना", "Permanent Address"), value: student.address || "—" },
      { label: tx("बुवाको नाम", "Father Name"), value: student.father_name || "—" },
      { label: tx("आमाको नाम", "Mother Name"), value: student.mother_name || "—" },
      { label: tx("अभिभावकको नाम", "Guardian Name"), value: student.local_guardian_name || student.guardian_name || "—" },
    ];

    if (editing) {
      return (
        <form onSubmit={saveStudentDetails} className="mx-auto max-w-2xl space-y-5">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {/* फोटो सम्पादन (Allowed) */}
            <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 text-center dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {tx("प्रोफाइल फोटो", "Profile Photo")}
              </p>
              <div className="mt-3 flex flex-col items-center gap-2.5">
                <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-indigo-50 shadow-md ring-1 ring-slate-200 dark:border-slate-800 dark:bg-indigo-950 dark:ring-slate-700">
                  {avatar ? (
                    <img src={avatar} alt={student.full_name} className="h-full w-full object-cover" />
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

            {/* मुख्य विवरण (Read-only — प्रशासनले मात्र बदल्ने) */}
            <div className="border-b border-slate-100 p-5 dark:border-slate-800">
              <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("क्याम्पस रेकर्ड (परिवर्तन गर्न मिल्दैन)", "Campus Record (Read-only)")}
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {readOnlyRows.map((r) => (
                  <div key={r.label} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{r.label}</p>
                    <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{r.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* विद्यार्थीले सम्पादन गर्न मिल्ने ५ विवरण (फोटो बाहेक) */}
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 sm:col-span-2 dark:text-indigo-400">
                {tx("तपाईंले अद्यावधिक गर्न मिल्ने विवरणहरू", "Details You Can Update")}
              </p>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {tx("फोन नम्बर", "Phone Number")}
                </span>
                <input className="field text-sm" value={stuPhone} onChange={(e) => setStuPhone(e.target.value)} placeholder="98XXXXXXXX" />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {tx("अभिभावकको फोन नम्बर", "Guardian Phone Number")}
                </span>
                <input className="field text-sm" value={stuGuardianPhone} onChange={(e) => setStuGuardianPhone(e.target.value)} placeholder="98XXXXXXXX" />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {tx("व्यक्तिगत इमेल", "Email Address")}
                </span>
                <input type="email" className="field text-sm" value={stuEmail} onChange={(e) => setStuEmail(e.target.value)} placeholder="example@gmail.com" />
                <span className="mt-0.5 block text-[11px] text-slate-400">
                  {tx(`लगइन आइडी: ${profile?.email ?? ""}`, `Login ID: ${profile?.email ?? ""}`)}
                </span>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {tx("ब्लड ग्रुप", "Blood Group")}
                </span>
                <select className="field text-sm" value={stuBloodGroup} onChange={(e) => setStuBloodGroup(e.target.value)}>
                  <option value="">{tx("— छान्नुहोस् —", "— Select —")}</option>
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {tx("अस्थायी ठेगाना", "Temporary Address")}
                </span>
                <input className="field text-sm" value={stuTempAddress} onChange={(e) => setStuTempAddress(e.target.value)} placeholder={tx("जस्तै: बेनी-७, म्याग्दी", "e.g., Beni-7, Myagdi")} />
              </label>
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

    // Read-only विद्यार्थी कार्ड
    const stuInfoItems = [
      { icon: Phone, label: tx("फोन नम्बर", "Phone"), value: stuPhone || "—" },
      { icon: Phone, label: tx("अभिभावकको फोन", "Guardian Phone"), value: stuGuardianPhone || "—" },
      { icon: Mail, label: tx("इमेल", "Email"), value: stuEmail || profile?.email || "—" },
      { icon: Droplets, label: tx("ब्लड ग्रुप", "Blood Group"), value: stuBloodGroup || "—" },
      { icon: MapPin, label: tx("अस्थायी ठेगाना", "Temporary Address"), value: stuTempAddress || "—" },
      { icon: MapPin, label: tx("स्थायी ठेगाना", "Permanent Address"), value: student.address || "—" },
    ];

    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="bg-gradient-to-br from-indigo-700 via-indigo-600 to-violet-600 px-5 pb-6 pt-7 text-center text-white">
            <div className="mx-auto h-24 w-24 overflow-hidden rounded-full border-4 border-white/80 bg-white/20 shadow-lg">
              {avatar ? (
                <img src={avatar} alt={student.full_name} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-white">
                  {initials}
                </div>
              )}
            </div>
            <h1 className="mt-3 text-xl font-bold leading-tight">{student.full_name}</h1>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {student.student_code} · {tx("विद्यार्थी", "Student")}
            </span>
          </div>

          <div className="divide-y divide-slate-100 p-4 dark:divide-slate-800 sm:p-5">
            {stuInfoItems.map((it) => {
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

  // EDIT मोड (शिक्षक/एडमिन/हेड)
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

  // READ-ONLY VIEW मोड (शिक्षक/एडमिन/हेड)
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
