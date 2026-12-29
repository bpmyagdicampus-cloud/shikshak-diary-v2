import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Clock, Lock, LogIn, QrCode, XCircle } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";

interface QrInfo {
  valid: boolean;
  reason?: string;
  require_login?: boolean;
  expires_at?: string;
  remaining_sec?: number;
  org_name?: string;
  class_name?: string;
  section_name?: string;
  subject_name?: string;
  scan_count?: number;
}

interface SubmitResult {
  ok: boolean;
  error?: string;
  already_marked?: boolean;
  student_name?: string;
  roll_no?: string;
  via_login?: boolean;
}

function getOrCreateDeviceId(): string {
  const key = "sd_qr_device_id";
  try {
    let val = localStorage.getItem(key);
    if (!val) {
      val = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, val);
    }
    return val;
  } catch {
    return "";
  }
}

export default function QrCheckIn() {
  const { tx } = useT();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const session = useAuthStore((s) => s.session);

  const sessionId = params.get("s") ?? "";
  const token = params.get("t") ?? "";

  const [info, setInfo] = useState<QrInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [remaining, setRemaining] = useState(0);
  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState<SubmitResult | null>(null);

  useEffect(() => {
    if (!sessionId || !token) {
      setInfo({ valid: false, reason: "invalid_link" });
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    supabase
      .rpc("get_qr_attendance_info", { p_session_id: sessionId, p_token: token })
      .then(({ data, error }) => {
        if (!alive) return;
        if (error || !data) {
          setInfo({ valid: false, reason: "not_found" });
        } else {
          const parsed = data as QrInfo;
          setInfo(parsed);
          setRemaining(parsed.remaining_sec ?? 0);
        }
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [sessionId, token]);

  useEffect(() => {
    if (!info?.valid || remaining <= 0) return;
    const id = window.setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => window.clearInterval(id);
  }, [info?.valid, remaining]);

  const humanError = (code?: string): string => {
    switch (code) {
      case "expired":
        return tx("२ मिनेटको समय सकिएको छ।", "The 2-minute attendance window has expired.");
      case "closed":
        return tx("शिक्षकले यो QR हाजिरी बन्द गरिसक्नुभएको छ।", "This QR attendance session has been closed.");
      case "invalid_token":
        return tx("पुरानो QR कोड स्क्यान भयो — कृपया स्क्रिनको नयाँ QR स्क्यान गर्नुहोस्।", "Outdated QR code — please scan the latest QR on screen.");
      case "login_required":
        return tx("यो कक्षामा हाजिरी गर्न लगइन अनिवार्य छ।", "Login is required for this attendance session.");
      case "student_not_linked":
        return tx("तपाईंको लगइन विद्यार्थी रेकर्डसँग जोडिएको छैन।", "Your account is not linked to an active student record.");
      case "identifier_required":
        return tx("कृपया रोल नं. वा स्टुडेन्ट कोड लेख्नुहोस्।", "Please enter your Roll No. or Student Code.");
      case "student_not_found":
        return tx("यो कक्षामा उक्त रोल नं. / कोड भएको विद्यार्थी भेटिएन।", "No active student matched that Roll No. / Code in this class.");
      case "device_already_used":
        return tx("यो मोबाइलबाट यस कक्षामा अर्को विद्यार्थीको हाजिरी पहिले नै लागिसकेको छ।", "This device has already been used for another student in this session.");
      default:
        return tx("हाजिरी दर्ता गर्न सकिएन। पुनः प्रयास गर्नुहोस्।", "Could not mark attendance. Please try again.");
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    const { data, error } = await supabase.rpc("submit_qr_attendance", {
      p_session_id: sessionId,
      p_token: token,
      p_identifier: identifier.trim() || null,
      p_device_id: getOrCreateDeviceId() || null,
    });
    setSubmitting(false);
    if (error || !data) {
      setErrorMsg(error?.message || humanError());
      return;
    }
    const res = data as SubmitResult;
    if (!res.ok) {
      setErrorMsg(humanError(res.error));
      return;
    }
    setDone(res);
  };

  const mins = Math.floor(remaining / 60);
  const secs = String(remaining % 60).padStart(2, "0");

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-white to-slate-100 p-4 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex flex-col items-center text-center">
          <span className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
            <QrCode className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
            {tx("QR हाजिरी", "QR Attendance Check-In")}
          </h1>
          {info?.org_name && (
            <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{info.org_name}</p>
          )}
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">{tx("जाँच हुँदैछ...", "Verifying QR...")}</p>
        ) : !info?.valid ? (
          <div className="space-y-3 text-center">
            <XCircle className="mx-auto h-12 w-12 text-rose-500" aria-hidden="true" />
            <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">{humanError(info?.reason)}</p>
            <p className="text-xs text-slate-500">
              {tx("कृपया शिक्षकको स्क्रिनमा देखिएको ताजा QR कोड पुनः स्क्यान गर्नुहोस्।", "Please scan the latest QR code on your teacher's screen.")}
            </p>
          </div>
        ) : done ? (
          <div className="space-y-3 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" aria-hidden="true" />
            <h2 className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {done.already_marked
                ? tx("हाजिरी पहिले नै दर्ता छ!", "Already Marked Present!")
                : tx("हाजिरी सफलतापूर्वक दर्ता भयो!", "Attendance Marked Present!")}
            </h2>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="font-bold text-slate-900 dark:text-slate-100">{done.student_name}</p>
              {done.roll_no && (
                <p className="text-xs text-slate-600 num dark:text-slate-400">
                  {tx("रोल नं.", "Roll No.")}: {done.roll_no}
                </p>
              )}
              <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                {info.class_name}
                {info.section_name ? ` (${info.section_name})` : ""} · {info.subject_name}
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-center dark:border-indigo-900/50 dark:bg-indigo-950/30">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{info.subject_name || tx("कक्षा", "Class")}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {info.class_name}
                {info.section_name ? ` (${info.section_name})` : ""}
              </p>
              <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-700 num shadow-sm dark:bg-slate-800 dark:text-indigo-200">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {remaining > 0 ? `${mins}:${secs} ${tx("बाँकी", "left")}` : tx("समय सकियो", "Expired")}
              </div>
            </div>

            {errorMsg && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            {info.require_login && !session ? (
              <div className="space-y-3 text-center">
                <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Lock className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  {tx("यो कक्षामा हाजिरी गर्न पहिले लगइन गर्नुहोस्।", "Please log in first to mark attendance for this class.")}
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="btn h-11 w-full gap-2 text-sm font-semibold"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  {tx("लगइन गर्नुहोस्", "Log In")}
                </button>
              </div>
            ) : session ? (
              <div className="space-y-3">
                <p className="text-center text-xs text-slate-500">
                  {tx("तपाईं लगइन हुनुहुन्छ — एक क्लिकमा हाजिरी लगाउनुहोस्।", "You are logged in — tap once to mark your attendance.")}
                </p>
                <button
                  type="submit"
                  disabled={submitting || remaining === 0}
                  className="btn h-11 w-full text-sm font-semibold disabled:opacity-50"
                >
                  {submitting ? tx("दर्ता हुँदैछ...", "Submitting...") : tx("मेरो हाजिरी लगाउनुहोस्", "Mark My Attendance")}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                    {tx("रोल नं. / विद्यार्थी कोड / रजिस्ट्रेसन नं.", "Roll No. / Student Code / Reg. No.")}
                  </span>
                  <input
                    className="field h-11 text-base"
                    placeholder={tx("जस्तै: 12 वा STU-012", "e.g. 12 or STU-012")}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoFocus
                  />
                </label>
                <button
                  type="submit"
                  disabled={submitting || remaining === 0}
                  className="btn h-11 w-full text-sm font-semibold disabled:opacity-50"
                >
                  {submitting ? tx("दर्ता हुँदैछ...", "Submitting...") : tx("हाजिरी लगाउनुहोस्", "Mark Present")}
                </button>
                <p className="text-center text-[11px] text-slate-400">
                  {tx("सुरक्षाको लागि एउटै मोबाइलबाट एक जनाको मात्र हाजिरी दर्ता हुन्छ।", "One device can mark attendance for one student per session.")}
                </p>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
