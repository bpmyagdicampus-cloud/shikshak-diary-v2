import { useMemo, useState } from "react";
import { Eye, EyeOff, Check, Camera, Trash2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import ProfileModal from "./ProfileModal";

/** प्रोफाइल भित्रका तीन फारम: पासवर्ड, इमेल, र प्रोफाइल सम्पादन */

const INPUT = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950";
const BTN = "inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold disabled:opacity-50";
const PRIMARY = `${BTN} bg-indigo-600 text-white hover:bg-indigo-700`;
const GHOST = `${BTN} border border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`;

export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const { tx } = useT();
  const { profile, reload } = useAuth();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const rules = [pw.length >= 8, /[a-z]/.test(pw), /[A-Z]/.test(pw), /\d/.test(pw), /[^A-Za-z0-9]/.test(pw)];
  const score = rules.filter(Boolean).length;
  const bar = score <= 1 ? "bg-rose-500" : score <= 3 ? "bg-amber-500" : "bg-emerald-500";

  const save = async () => {
    setErr(null);
    if (score < 5) return setErr(tx("पासवर्ड नियम पूरा गर्नुहोस्।", "Password does not meet all rules."));
    if (pw !== pw2) return setErr(tx("दुवै पासवर्ड मिलेनन्।", "The passwords do not match."));
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (!error && profile?.must_change_password) await supabase.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
    setBusy(false);
    if (error) return setErr(error.message);
    await reload();
    onClose();
  };

  return (
    <ProfileModal title={tx("पासवर्ड परिवर्तन", "Change password")} subtitle={tx("कम्तीमा ८ अक्षर, ठूलो/सानो अक्षर, अंक र विशेष चिन्ह", "At least 8 characters, upper and lower case, a number and a symbol")} onClose={onClose}
      footer={<><button className={GHOST} onClick={onClose}>{tx("रद्द", "Cancel")}</button><button className={PRIMARY} disabled={busy} onClick={() => void save()}>{tx("पासवर्ड बदल्नुहोस्", "Change password")}</button></>}>
      <div className="space-y-4">
        <label className="block text-sm"><span className="mb-1.5 block font-medium">{tx("नयाँ पासवर्ड", "New password")}</span>
          <div className="relative"><input className={INPUT} type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={tx("देखाउनुहोस्/लुकाउनुहोस्", "Show/hide")}>{show ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button>
          </div>
        </label>
        <div>
          <div className="grid grid-cols-5 gap-1.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 rounded-full ${i < score ? bar : "bg-slate-200 dark:bg-slate-700"}`} />)}</div>
          <ul className="mt-2 grid grid-cols-2 gap-1 text-xs">
            {[tx("८ अक्षर", "8+ characters"), tx("सानो अक्षर", "Lowercase"), tx("ठूलो अक्षर", "Uppercase"), tx("अंक", "Number"), tx("विशेष चिन्ह", "Symbol")].map((r, i) => (
              <li key={r} className={`inline-flex items-center gap-1 ${rules[i] ? "text-emerald-600" : "text-slate-500"}`}><Check className="h-3.5 w-3.5" aria-hidden="true" />{r}</li>
            ))}
          </ul>
        </div>
        <label className="block text-sm"><span className="mb-1.5 block font-medium">{tx("पासवर्ड दोहोर्याउनुहोस्", "Confirm new password")}</span>
          <input className={INPUT} type={show ? "text" : "password"} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></label>
        {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
      </div>
    </ProfileModal>
  );
}

export function ChangeEmailModal({ onClose }: { onClose: () => void }) {
  const { tx } = useT();
  const { profile } = useAuth();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const valid = useMemo(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), [email]);

  const save = async () => {
    setErr(null);
    if (!valid) return setErr(tx("इमेल सही ढाँचामा लेख्नुहोस्।", "Enter a valid email."));
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ email: email.trim() });
    setBusy(false);
    if (error) return setErr(error.message);
    setDone(true);
  };

  return (
    <ProfileModal title={tx("इमेल परिवर्तन", "Change email")} subtitle={profile?.email ?? undefined} onClose={onClose}
      footer={done ? <button className={PRIMARY} onClick={onClose}>{tx("ठिक छ", "OK")}</button> : <><button className={GHOST} onClick={onClose}>{tx("रद्द", "Cancel")}</button><button className={PRIMARY} disabled={busy} onClick={() => void save()}>{tx("इमेल बदल्नुहोस्", "Change email")}</button></>}>
      {done ? <p className="text-sm text-slate-700 dark:text-slate-200">{tx("नयाँ इमेलमा पुष्टि लिङ्क पठाइएको छ। लिङ्क थिचेपछि इमेल परिवर्तन हुन्छ।", "A confirmation link was sent to the new email. Your email changes after you open it.")}</p> : (
        <div className="space-y-3">
          <label className="block text-sm"><span className="mb-1.5 block font-medium">{tx("नयाँ इमेल", "New email")}</span><input className={INPUT} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
        </div>
      )}
    </ProfileModal>
  );
}

/** फोटो: browser मा 256px वर्गमा घटाएर data URL (क्याम्पस लोगो जस्तै) */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    const s = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function EditProfileModal({ onClose }: { onClose: () => void }) {
  const { tx } = useT();
  const { profile, reload } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [photo, setPhoto] = useState<string | null>(profile?.avatar_url ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pick = async (f: File | null) => {
    setErr(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) return setErr(tx("फोटो फाइल छान्नुहोस्।", "Choose an image file."));
    try { setPhoto(await shrinkImage(f)); } catch { setErr(tx("फोटो पढ्न सकिएन।", "Could not read the image.")); }
  };

  const save = async () => {
    if (!profile) return;
    if (!name.trim()) return setErr(tx("नाम लेख्नुहोस्।", "Enter your name."));
    setBusy(true);
    const { error } = await supabase.from("profiles").update({ full_name: name.trim(), avatar_url: photo }).eq("id", profile.id);
    setBusy(false);
    if (error) return setErr(error.message);
    await reload();
    onClose();
  };

  return (
    <ProfileModal title={tx("मेरो प्रोफाइल", "My profile")} subtitle={tx("नाम र फोटो सम्पादन गर्नुहोस्।", "Update your name and photo.")} onClose={onClose}
      footer={<><button className={GHOST} onClick={onClose}>{tx("रद्द", "Cancel")}</button><button className={PRIMARY} disabled={busy} onClick={() => void save()}>{tx("परिवर्तन सेभ गर्नुहोस्", "Save changes")}</button></>}>
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-3">
          {photo ? <img src={photo} alt="" className="h-28 w-28 rounded-full object-cover ring-4 ring-indigo-100 dark:ring-indigo-950" /> : <span className="flex h-28 w-28 items-center justify-center rounded-full bg-indigo-100 text-2xl font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200">{(name || "U").slice(0, 1).toUpperCase()}</span>}
          <div className="flex gap-2">
            <label className={`${GHOST} cursor-pointer`}><Camera className="mr-1.5 h-4 w-4" aria-hidden="true" />{tx("फोटो छान्नुहोस्", "Upload photo")}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0] ?? null)} /></label>
            {photo && <button type="button" className={`${GHOST} text-rose-600`} onClick={() => setPhoto(null)}><Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />{tx("हटाउनुहोस्", "Remove")}</button>}
          </div>
          <p className="text-xs text-slate-500">{tx("JPG, PNG वा GIF · स्वतः घटाइन्छ", "JPG, PNG or GIF · resized automatically")}</p>
        </div>
        <label className="block text-sm"><span className="mb-1.5 block font-medium">{tx("पूरा नाम *", "Full name *")}</span><input className={INPUT} value={name} onChange={(e) => setName(e.target.value)} /></label>
        {err && <p role="alert" className="text-sm text-rose-600">{err}</p>}
      </div>
    </ProfileModal>
  );
}
