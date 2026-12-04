import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { resizeImage } from "../lib/images";
import BsDateInput from "../components/common/BsDateInput";

/** मेरो खाता: फोटो, व्यक्तिगत विवरण, र पासवर्ड परिवर्तन */

const CARD = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const LABEL = "mb-1 block text-sm font-medium text-slate-700";

export default function Account() {
  const { tx } = useT();
  const { profile, session, reload } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const forced = !!profile?.must_change_password;

  // व्यक्तिगत विवरण
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [designation, setDesignation] = useState("");
  const [qualification, setQualification] = useState("");
  const [joined, setJoined] = useState("");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);

  // पासवर्ड
  const [current, setCurrent] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwOk, setPwOk] = useState(false);
  const [busy, setBusy] = useState(false);

  const [roleLine, setRoleLine] = useState("");

  useEffect(() => {
    if (!profile) return;
    supabase
      .from("profiles")
      .select("full_name,phone,address,designation,qualification,joined_on,avatar_url")
      .eq("id", profile.id)
      .maybeSingle()
      .then(({ data }) => {
        const d = data as { full_name: string; phone: string | null; address: string | null; designation: string | null; qualification: string | null; joined_on: string | null; avatar_url: string | null } | null;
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
      .select("role,departments(name)")
      .eq("user_id", profile.id)
      .eq("org_id", orgId)
      .eq("is_active", true)
      .then(({ data }) => {
        const rows = (data ?? []) as unknown as { role: string }[];
        setRoleLine(rows.map((r) => r.role).join(", "));
      });
  }, [orgId, profile]);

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
    toast.success(tx("व्यक्तिगत विवरण सेभ भयो", "Personal details saved"));
    await reload();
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

  const changePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg("");
    setPwOk(false);
    if (p1.length < 8) return setPwMsg(tx("नयाँ पासवर्ड कम्तीमा ८ अक्षरको हुनुपर्छ।", "New password must be at least 8 characters."));
    if (p1 !== p2) return setPwMsg(tx("दुवै नयाँ पासवर्ड मिलेनन्।", "The two new passwords do not match."));
    if (p1 === current) return setPwMsg(tx("नयाँ पासवर्ड पुरानैसँग उही हुन सक्दैन।", "New password must differ from the current one."));
    const email = session?.user.email;
    if (!email) return setPwMsg(tx("इमेल फेला परेन।", "Email not found."));

    setBusy(true);
    if (!forced) {
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password: current });
      if (authErr) {
        setBusy(false);
        return setPwMsg(tx("हालको पासवर्ड गलत छ।", "The current password is incorrect."));
      }
    }
    const { error } = await supabase.auth.updateUser({ password: p1 });
    if (error) {
      setBusy(false);
      return setPwMsg(error.message);
    }
    if (forced && profile) {
      await supabase.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
      await reload();
    }
    setBusy(false);
    setCurrent("");
    setP1("");
    setP2("");
    setPwOk(true);
    setPwMsg(tx("पासवर्ड सफलतापूर्वक परिवर्तन भयो।", "Password changed successfully."));
  };

  const initials = fullName.split(" ").slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">{tx("मेरो खाता", "My account")}</h1>

      {/* प्रोफाइल हेडर: फोटो + नाम */}
      <section className={`${CARD} flex flex-wrap items-center gap-5`}>
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100">
          {avatar ? (
            <img src={avatar} alt={fullName} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-brand">{initials || "?"}</div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xl font-semibold text-slate-900">{fullName || profile?.email}</div>
          <div className="text-sm text-slate-500">{profile?.email}</div>
          {roleLine && <div className="mt-1 text-xs text-slate-500">{roleLine}</div>}
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
              {tx("फोटो बदल्नुहोस्", "Change photo")}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onPhoto(f); e.target.value = ""; }} />
            </label>
            {avatar && <button type="button" className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-red-600 hover:bg-slate-50" onClick={() => void removePhoto()}>{tx("फोटो हटाउनुहोस्", "Remove photo")}</button>}
          </div>
        </div>
      </section>

      {/* व्यक्तिगत विवरण */}
      <form onSubmit={saveDetails} className={`${CARD} space-y-5`}>
        <div className="text-lg font-semibold text-slate-900">{tx("व्यक्तिगत विवरण", "Personal details")}</div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <div className={LABEL}>{tx("पूरा नाम *", "Full name *")}</div>
            <input className="field" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div>
            <div className={LABEL}>{tx("फोन", "Phone")}</div>
            <input className="field" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <div className={LABEL}>{tx("इमेल (परिवर्तन प्रशासकबाट)", "Email (changed by admin)")}</div>
            <input className="field bg-slate-50" value={profile?.email ?? ""} disabled />
          </div>
          <div className="sm:col-span-2">
            <div className={LABEL}>{tx("ठेगाना", "Address")}</div>
            <input className="field" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div>
            <div className={LABEL}>{tx("पद", "Designation")}</div>
            <input className="field" value={designation} onChange={(e) => setDesignation(e.target.value)} />
          </div>
          <div>
            <div className={LABEL}>{tx("योग्यता", "Qualification")}</div>
            <input className="field" value={qualification} onChange={(e) => setQualification(e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <BsDateInput label={tx("नियुक्ति मिति", "Joined on")} optional value={joined} onChange={setJoined} />
          </div>
        </div>
        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button type="submit" className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50" disabled={savingDetails}>
            {tx("सेभ गर्नुहोस्", "Save")}
          </button>
        </div>
      </form>

      {/* पासवर्ड */}
      <form onSubmit={changePassword} className={`${CARD} space-y-4`}>
        <div className="text-lg font-semibold text-slate-900">{tx("पासवर्ड परिवर्तन", "Change password")}</div>
        {forced && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            {tx("तपाईंको पासवर्ड रिसेट गरिएको छ। अगाडि बढ्न नयाँ पासवर्ड सेट गर्नुहोस्।", "Your password was reset. Set a new password to continue.")}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          {!forced && (
            <div>
              <div className={LABEL}>{tx("हालको पासवर्ड", "Current password")}</div>
              <input className="field" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
            </div>
          )}
          <div>
            <div className={LABEL}>{tx("नयाँ पासवर्ड", "New password")}</div>
            <input className="field" type="password" autoComplete="new-password" required value={p1} onChange={(e) => setP1(e.target.value)} />
          </div>
          <div>
            <div className={LABEL}>{tx("पुनः लेख्नुहोस्", "Confirm new password")}</div>
            <input className="field" type="password" autoComplete="new-password" required value={p2} onChange={(e) => setP2(e.target.value)} />
          </div>
        </div>
        {pwMsg && <p className={`text-sm ${pwOk ? "text-emerald-700" : "text-red-600"}`}>{pwMsg}</p>}
        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button type="submit" className="rounded-lg bg-brand px-5 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50" disabled={busy}>
            {tx("परिवर्तन गर्नुहोस्", "Change password")}
          </button>
        </div>
      </form>
    </div>
  );
}
