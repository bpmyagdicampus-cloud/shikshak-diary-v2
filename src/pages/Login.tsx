import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useT, type Lang } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { normalizeLoginIdentifier } from "../lib/studentAuth";

const SITE = typeof window !== "undefined" ? window.location.origin : "";

export default function Login() {
  const { t, lang, setLang, tx } = useT();
  const { session } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const forgot = async () => {
    setErr("");
    setInfo("");
    if (!email.trim()) return setErr(tx("पहिले इमेल लेख्नुहोस्।", "Enter your email first."));
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${SITE}/reset-password` });
    if (error) return setErr(error.message);
    setInfo(tx("रिसेट लिंक इमेलमा पठाइयो। इमेल जाँच्नुहोस्।", "A reset link was sent to your email."));
  };

  if (session) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const loginEmail = normalizeLoginIdentifier(email);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
    setBusy(false);
    if (error) setErr(error.message);
  };

  const pick = (l: Lang) => setLang(l);

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          <div className="text-xl font-bold text-brand">{t("appName")}</div>
        </div>

        {/* लगइनमै भाषा छान्ने */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-slate-500">{t("language")}</span>
          <div className="flex gap-1">
            <button type="button" className={lang === "ne" ? "btn px-3 py-1" : "btn-ghost px-3 py-1"} onClick={() => pick("ne")}>नेपाली</button>
            <button type="button" className={lang === "en" ? "btn px-3 py-1" : "btn-ghost px-3 py-1"} onClick={() => pick("en")}>English</button>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("इमेल वा विद्यार्थी ID", "Email or Student ID")}</span>
            <input className="field" type="text" autoComplete="username" placeholder={tx("जस्तै: ST00001 वा email@example.com", "e.g. ST00001 or email@example.com")} required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{t("password")}</span>
            <input className="field" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {err && <p className="text-sm text-red-600">{err}</p>}
          {info && <p className="text-sm text-emerald-700">{info}</p>}
          <button type="button" className="w-full text-sm text-brand underline" onClick={() => void forgot()}>
            {tx("पासवर्ड बिर्सनुभयो?", "Forgot password?")}
          </button>
          <button className="btn w-full" disabled={busy}>{t("signIn")}</button>
        </form>
      </div>
    </div>
  );
}
