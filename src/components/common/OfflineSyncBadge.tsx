import { useEffect, useRef, useState } from "react";
import { Wifi, WifiOff, RefreshCw, CheckCircle2, CloudUpload, Trash2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useOfflineSync } from "../../lib/offlineSync";

export default function OfflineSyncBadge() {
  const { tx } = useT();
  const sync = useOfflineSync();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const pillCls =
    sync.status === "offline"
      ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-600/50 dark:bg-amber-950/60 dark:text-amber-200"
      : sync.status === "syncing"
        ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/50 dark:bg-indigo-950/60 dark:text-indigo-200"
        : sync.pendingCount > 0
          ? "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-600/50 dark:bg-sky-950/60 dark:text-sky-200"
          : "border-emerald-200 bg-emerald-50/80 text-emerald-700 dark:border-emerald-700/50 dark:bg-emerald-950/40 dark:text-emerald-300";

  const statusText =
    sync.status === "offline"
      ? tx("अफलाइन", "Offline")
      : sync.status === "syncing"
        ? tx("सिंक हुँदै…", "Syncing…")
        : sync.pendingCount > 0
          ? tx(`बाँकी ${sync.pendingCount}`, `${sync.pendingCount} pending`)
          : tx("अनलाइन", "Synced");

  const formattedLastSync = sync.lastSyncedAt
    ? new Date(sync.lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={tx("अफलाइन सिंक स्थिति", "Offline sync status")}
        title={tx("अफलाइन सिंक स्थिति", "Offline sync status")}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2 text-xs font-semibold transition-all hover:opacity-90 sm:h-9 sm:px-2.5 ${pillCls}`}
      >
        {sync.status === "offline" ? (
          <WifiOff className="h-3.5 w-3.5 shrink-0 animate-pulse" aria-hidden="true" />
        ) : sync.status === "syncing" ? (
          <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
        ) : sync.pendingCount > 0 ? (
          <CloudUpload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
        )}
        <span className="hidden sm:inline whitespace-nowrap">{statusText}</span>
        {sync.pendingCount > 0 && (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-current/15 px-1 text-[10px] font-bold sm:hidden">
            {sync.pendingCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-16 z-50 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-80 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {sync.online ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Wifi className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
              ) : (
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300">
                  <WifiOff className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
              )}
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {sync.online
                    ? tx("इन्टरनेट जडान सक्रिय छ", "Connected & Online")
                    : tx("अफलाइन मोड सक्रिय छ", "Offline Mode Active")}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formattedLastSync
                    ? tx(`अन्तिम सिंक: ${formattedLastSync}`, `Last synced: ${formattedLastSync}`)
                    : tx("सबै डेटा अद्यावधिक छ", "All data is up to date")}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
            {sync.pendingCount === 0 ? (
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tx("सिंक गर्न बाँकी कुनै अफलाइन रेकर्ड छैन।", "No pending offline items waiting to sync.")}</span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  {tx(`सिंक गर्न बाँकी (${sync.pendingCount})`, `Pending sync (${sync.pendingCount})`)}
                </p>
                <ul className="max-h-36 space-y-1.5 overflow-y-auto">
                  {sync.queue.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 shadow-2xs dark:bg-slate-900"
                    >
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">{item.label}</span>
                      <button
                        type="button"
                        onClick={() => sync.removeItem(item.id)}
                        aria-label={tx("हटाउनुहोस्", "Remove")}
                        className="shrink-0 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {tx("नेट फर्केपछि स्वतः सिंक हुन्छ", "Auto-syncs on reconnect")}
            </span>
            <button
              type="button"
              disabled={!sync.online || sync.syncing}
              onClick={() => void sync.syncNow()}
              className="btn btn-sm whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${sync.syncing ? "animate-spin" : ""}`} aria-hidden="true" />
              {tx("अहिले सिंक", "Sync now")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
