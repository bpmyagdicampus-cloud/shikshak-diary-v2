import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Check, Copy, Lock, QrCode, RefreshCw, Square, Users, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { generateQrMatrix, qrMatrixToSvgPath } from "../../lib/qrCode";

interface ScanRow {
  student_id: string;
  student_name: string;
  roll_no: string | null;
  student_code: string | null;
  via_login: boolean;
  scanned_at: string;
}

interface QrAttendanceModalProps {
  open: boolean;
  onClose: () => void;
  classSubjectId: string;
  classSubjectLabel: string;
  sectionId: string | null;
  entryDate: string;
  rosterCount: number;
  onApplyScans: (presentStudentIds: string[]) => void;
}

const SESSION_DURATION_SEC = 120; // 2 minutes
const TOKEN_ROTATE_SEC = 30; // rotate QR token every 30s to prevent proxy screenshots

function randomToken(len = 8): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghijkmnpqrstuvwxyz";
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => chars[b % chars.length]).join("");
}

export default function QrAttendanceModal({
  open,
  onClose,
  classSubjectId,
  classSubjectLabel,
  sectionId,
  entryDate,
  rosterCount,
  onApplyScans,
}: QrAttendanceModalProps) {
  const { tx } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [requireLogin, setRequireLogin] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [token, setToken] = useState<string>("");
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const stopSession = useCallback(async (sid: string | null) => {
    if (!sid) return;
    await supabase.from("attendance_qr_sessions").update({ is_active: false }).eq("id", sid);
  }, []);

  const startSession = async () => {
    if (!orgId || !userId || !classSubjectId) {
      toast.error(tx("पहिले कक्षा र विषय छान्नुहोस्।", "Select a class & subject first."));
      return;
    }
    setBusy(true);
    const firstToken = randomToken(8);
    const expMs = Date.now() + SESSION_DURATION_SEC * 1000;
    const { data, error } = await supabase
      .from("attendance_qr_sessions")
      .insert({
        org_id: orgId,
        class_subject_id: classSubjectId,
        section_id: sectionId,
        entry_date: entryDate || new Date().toISOString().slice(0, 10),
        token: firstToken,
        prev_token: null,
        require_login: requireLogin,
        expires_at: new Date(expMs).toISOString(),
        is_active: true,
        created_by: userId,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      toast.error(error?.message || tx("QR सेसन सुरु गर्न सकिएन।", "Could not start QR session."));
      return;
    }
    setScans([]);
    setSessionId(data.id);
    setToken(firstToken);
    setExpiresAt(expMs);
    setRemainingSec(SESSION_DURATION_SEC);
  };

  // Countdown timer
  useEffect(() => {
    if (!open || !sessionId || expiresAt <= 0) return;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingSec(rem);
      if (rem === 0) {
        void stopSession(sessionId);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [open, sessionId, expiresAt, stopSession]);

  // Rolling token every 30s (prevents sharing screenshot outside class)
  useEffect(() => {
    if (!open || !sessionId || remainingSec <= 0) return;
    const id = window.setInterval(async () => {
      if (Date.now() >= expiresAt) return;
      const nextToken = randomToken(8);
      const { error } = await supabase
        .from("attendance_qr_sessions")
        .update({ prev_token: token, token: nextToken })
        .eq("id", sessionId);
      if (!error) setToken(nextToken);
    }, TOKEN_ROTATE_SEC * 1000);
    return () => window.clearInterval(id);
  }, [open, sessionId, token, expiresAt, remainingSec]);

  // Poll live scans every 3s
  useEffect(() => {
    if (!open || !sessionId) return;
    let alive = true;
    const fetchScans = async () => {
      const { data } = await supabase
        .from("attendance_qr_scans")
        .select("student_id,student_name,roll_no,student_code,via_login,scanned_at")
        .eq("session_id", sessionId)
        .order("scanned_at", { ascending: false });
      if (alive && Array.isArray(data)) setScans(data as ScanRow[]);
    };
    void fetchScans();
    const id = window.setInterval(() => {
      void fetchScans();
    }, 3000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [open, sessionId]);

  const checkInUrl = useMemo(() => {
    if (!sessionId || !token) return "";
    return `${window.location.origin}/qr?s=${sessionId}&t=${token}`;
  }, [sessionId, token]);

  const qrSvg = useMemo(() => {
    if (!checkInUrl) return null;
    try {
      return qrMatrixToSvgPath(generateQrMatrix(checkInUrl), 3);
    } catch {
      return null;
    }
  }, [checkInUrl]);

  const handleCopy = async () => {
    if (!checkInUrl) return;
    try {
      await navigator.clipboard.writeText(checkInUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(tx("लिङ्क कपी गर्न सकिएन।", "Could not copy link."));
    }
  };

  const handleApplyAndClose = async () => {
    if (sessionId) await stopSession(sessionId);
    onApplyScans(scans.map((s) => s.student_id));
    setSessionId(null);
    setToken("");
    setExpiresAt(0);
    setRemainingSec(0);
    onClose();
  };

  const handleClose = async () => {
    if (sessionId && remainingSec > 0) await stopSession(sessionId);
    setSessionId(null);
    setToken("");
    setExpiresAt(0);
    setRemainingSec(0);
    onClose();
  };

  if (!open) return null;

  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, "0");
  const isExpired = Boolean(sessionId && remainingSec === 0);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tx("२ मिनेटको QR हाजिरी", "2-Minute QR Attendance")}
      onClick={() => void handleClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
      >
        {/* Fixed Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <QrCode className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              {tx("२ मिनेटको QR हाजिरी", "2-Minute QR Attendance")}
            </h2>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">{classSubjectLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleClose()}
            aria-label={tx("बन्द गर्नुहोस्", "Close")}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!sessionId ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {tx("कक्षामा ठूलो QR कोड देखाउनुहोस् — विद्यार्थीले मोबाइल क्यामेराबाट स्क्यान गरेर २ मिनेटभित्र १-क्लिकमा हाजिरी लगाउन सक्छन्।", "Show a live QR code on screen — students scan with their phone camera to mark attendance within 2 minutes.")}
              </p>

              <div className="space-y-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                  <input
                    type="radio"
                    name="qr-mode"
                    className="mt-1"
                    checked={!requireLogin}
                    onChange={() => setRequireLogin(false)}
                  />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {tx("लगइन सहित र बिना दुवै (सिफारिस गरिएको)", "With & without login (Recommended)")}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tx("लगइन भएका विद्यार्थीले १-क्लिकमा र लगइन नभएका विद्यार्थीले रोल नं./कोड हालेर हाजिरी लगाउन सक्छन्।", "Logged-in students mark in 1 tap; guests mark using Roll No. or Student Code (1 device = 1 check-in).")}
                    </p>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 transition hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                  <input
                    type="radio"
                    name="qr-mode"
                    className="mt-1"
                    checked={requireLogin}
                    onChange={() => setRequireLogin(true)}
                  />
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <Lock className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                      {tx("लगइन अनिवार्य (कडा सुरक्षा)", "Login required (Strict)")}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {tx("केवल आफ्नो एकाउन्टमा लगइन भएका विद्यार्थीले मात्र हाजिरी लगाउन पाउँछन्।", "Only authenticated students linked to their account can mark attendance.")}
                    </p>
                  </div>
                </label>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void startSession()}
                className="btn h-11 w-full gap-2 text-sm font-semibold"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                {busy ? tx("सुरु हुँदैछ...", "Starting...") : tx("२ मिनेटको QR सुरु गर्नुहोस्", "Start 2-Minute QR")}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Countdown & Live Count */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 num dark:text-emerald-400">
                  <Users className="h-4 w-4" aria-hidden="true" />
                  {tx("उपस्थित", "Present")}: {scans.length}
                  {rosterCount > 0 ? ` / ${rosterCount}` : ""}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-extrabold num ${
                    isExpired
                      ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      : remainingSec <= 30
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                  }`}
                >
                  {isExpired ? tx("समय सकियो", "Expired") : `${mins}:${secs}`}
                </span>
              </div>

              {/* QR Display */}
              {!isExpired && qrSvg ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700">
                  <svg
                    viewBox={qrSvg.viewBox}
                    className="h-56 w-56 sm:h-64 sm:w-64"
                    role="img"
                    aria-label={tx("हाजिरी QR कोड", "Attendance QR code")}
                  >
                    <rect width="100%" height="100%" fill="#ffffff" />
                    <path d={qrSvg.d} fill="#0f172a" />
                  </svg>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      {tx("सुरक्षाको लागि हरेक ३० सेकेन्डमा कोड बदलिन्छ", "Token refreshes every 30s")}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                    >
                      {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                      {copied ? tx("कपी भयो", "Copied") : tx("लिङ्क कपी", "Copy link")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
                  {tx("२ मिनेटको समय सकिएको छ। तल 'डायरीमा सार्नुहोस्' थिचेर हाजिरी लागू गर्नुहोस्।", "2-minute window ended. Click 'Apply to Diary' below to save scanned students.")}
                </div>
              )}

              {/* Live scanned list */}
              <div>
                <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  {tx("हाजिरी लागेका विद्यार्थीहरू", "Checked-in Students")} ({scans.length})
                </h3>
                {scans.length === 0 ? (
                  <p className="rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-3 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40">
                    {tx("विद्यार्थीले स्क्यान गर्दैछन्...", "Waiting for students to scan...")}
                  </p>
                ) : (
                  <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                    {scans.map((s) => (
                      <li key={s.student_id} className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs odd:bg-slate-50 dark:odd:bg-slate-800/50">
                        <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                          {s.roll_no ? `#${s.roll_no} · ` : ""}
                          {s.student_name}
                        </span>
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${s.via_login ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                          {s.via_login ? tx("लगइन", "Login") : tx("रोल नं.", "Guest")}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        {sessionId && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                void stopSession(sessionId);
                setRemainingSec(0);
              }}
              disabled={isExpired}
              className="btn-ghost h-9 gap-1.5 px-3 text-xs text-rose-600 disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("रोक्नुहोस्", "Stop QR")}
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => void handleClose()} className="btn-ghost h-9 px-3 text-xs">
                {tx("बन्द", "Close")}
              </button>
              <button
                type="button"
                onClick={() => void handleApplyAndClose()}
                disabled={scans.length === 0}
                className="btn h-9 gap-1.5 px-4 text-xs font-semibold disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {tx(`डायरीमा सार्नुहोस् (${scans.length})`, `Apply to Diary (${scans.length})`)}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
