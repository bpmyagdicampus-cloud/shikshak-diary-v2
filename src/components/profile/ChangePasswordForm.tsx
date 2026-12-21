import { useState, type FormEvent } from "react";
import { Lock, Eye, EyeOff, KeyRound, CheckCircle2, AlertCircle } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { useT } from "../../lib/i18n";

interface Props {
  onSuccess?: () => void;
  onCancel?: () => void;
}

function scorePassword(pw: string): number {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/[0-9]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

/**
 * भिडियोको जस्तै आकर्षक र छुट्टै "पासवर्ड परिवर्तन" फाराम
 */
export default function ChangePasswordForm({ onSuccess, onCancel }: Props) {
  const { tx } = useT();
  const { profile, session, reload } = useAuth();
  const forced = !!profile?.must_change_password;

  const [current, setCurrent] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [showCur, setShowCur] = useState(false);
  const [showP1, setShowP1] = useState(false);
  const [showP2, setShowP2] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);

  const strength = scorePassword(p1);
  const strengthLabel =
    strength <= 1
      ? tx("कमजोर", "Weak")
      : strength === 2
        ? tx("मध्यम", "Fair")
        : strength === 3
          ? tx("राम्रो", "Good")
          : tx("बलियो", "Strong");
  const strengthColor =
    strength <= 1
      ? "bg-rose-500"
      : strength === 2
        ? "bg-amber-500"
        : strength === 3
          ? "bg-sky-500"
          : "bg-emerald-500";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMsg("");
    setOk(false);
    if (p1.length < 8) {
      return setMsg(tx("नयाँ पासवर्ड कम्तीमा ८ अक्षरको हुनुपर्छ।", "New password must be at least 8 characters."));
    }
    if (p1 !== p2) {
      return setMsg(tx("दुवै नयाँ पासवर्ड मिलेनन्।", "The two new passwords do not match."));
    }
    if (!forced && p1 === current) {
      return setMsg(tx("नयाँ पासवर्ड पुरानैसँग उही हुन सक्दैन।", "New password must differ from the current one."));
    }
    const email = session?.user.email;
    if (!email) {
      return setMsg(tx("इमेल फेला परेन।", "Email not found."));
    }

    setBusy(true);
    if (!forced) {
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password: current });
      if (authErr) {
        setBusy(false);
        return setMsg(tx("हालको पासवर्ड गलत छ।", "Current password is incorrect."));
      }
    }
    const { error } = await supabase.auth.updateUser({ password: p1 });
    if (error) {
      setBusy(false);
      return setMsg(error.message);
    }
    if (forced && profile) {
      await supabase.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
      await reload();
    }
    setBusy(false);
    setCurrent("");
    setP1("");
    setP2("");
    setOk(true);
    setMsg(tx("पासवर्ड सफलतापूर्वक परिवर्तन भयो।", "Password changed successfully."));
    onSuccess?.();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex flex-col items-center text-center pb-1">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md">
          <KeyRound className="h-6 w-6" aria-hidden="true" />
        </span>
        <h3 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
          {tx("आफ्नो खाताको पासवर्ड परिवर्तन गर्नुहोस्", "Update your account password")}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {tx("कम्तीमा ८ अक्षर — ठूलो, सानो अक्षर, अङ्क र विशेष चिन्ह राख्दा सुरक्षित हुन्छ।", "Minimum 8 characters — include uppercase, lowercase, number and symbol.")}
        </p>
      </div>

      {forced && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx("तपाईंको पासवर्ड रिसेट गरिएको छ। अगाडि बढ्न नयाँ पासवर्ड सेट गर्नुहोस्।", "Your password was reset. Set a new password to continue.")}</span>
        </div>
      )}

      {!forced && (
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {tx("हालको पासवर्ड", "Current Password")}
          </span>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type={showCur ? "text" : "password"}
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              placeholder={tx("हालको पासवर्ड लेख्नुहोस्", "Enter current password")}
              className="field pl-9 pr-10 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowCur((v) => !v)}
              aria-label={tx("पासवर्ड देखाउनुहोस्/लुकाउनुहोस्", "Toggle password visibility")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              {showCur ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>
      )}

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {tx("नयाँ पासवर्ड", "New Password")}
        </span>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type={showP1 ? "text" : "password"}
            autoComplete="new-password"
            required
            value={p1}
            onChange={(e) => setP1(e.target.value)}
            placeholder={tx("नयाँ पासवर्ड लेख्नुहोस्", "Enter new password")}
            className="field pl-9 pr-10 text-sm"
          />
          <button
            type="button"
            onClick={() => setShowP1((v) => !v)}
            aria-label={tx("पासवर्ड देखाउनुहोस्/लुकाउनुहोस्", "Toggle password visibility")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            {showP1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>

        {p1.length > 0 && (
          <div className="mt-2 space-y-1">
            <div className="flex gap-1">
              {[1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 flex-1 rounded-full transition-colors ${
                    i <= strength ? strengthColor : "bg-slate-200 dark:bg-slate-700"
                  }`}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{tx("पासवर्ड बल", "Password strength")}</span>
              <span className="font-semibold text-slate-700 dark:text-slate-200">{strengthLabel}</span>
            </div>
          </div>
        )}
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
          {tx("नयाँ पासवर्ड पुनः लेख्नुहोस्", "Confirm New Password")}
        </span>
        <div className="relative">
          <CheckCircle2
            className={`pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ${
              p2.length > 0 && p1 === p2 ? "text-emerald-500" : "text-slate-400"
            }`}
            aria-hidden="true"
          />
          <input
            type={showP2 ? "text" : "password"}
            autoComplete="new-password"
            required
            value={p2}
            onChange={(e) => setP2(e.target.value)}
            placeholder={tx("नयाँ पासवर्ड फेरि लेख्नुहोस्", "Re-enter new password")}
            className="field pl-9 pr-10 text-sm"
          />
          <button
            type="button"
            onClick={() => setShowP2((v) => !v)}
            aria-label={tx("पासवर्ड देखाउनुहोस्/लुकाउनुहोस्", "Toggle password visibility")}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            {showP2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </label>

      {msg && (
        <div
          className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
            ok
              ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          {ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{msg}</span>
        </div>
      )}

      <div className="space-y-2 pt-2">
        <button type="submit" disabled={busy} className="btn w-full justify-center">
          {busy ? tx("परिवर्तन हुँदैछ…", "Updating…") : tx("पासवर्ड परिवर्तन गर्नुहोस्", "Change Password")}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-ghost w-full justify-center text-xs">
            {tx("रद्द गर्नुहोस्", "Cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
