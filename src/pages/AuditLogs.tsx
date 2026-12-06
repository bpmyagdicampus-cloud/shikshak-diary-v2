import { useState } from "react";
import { ChevronLeft, ChevronRight, AlertTriangle, RefreshCw } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";
import { useAuditLogs, PAGE_SIZE, type AuditFilterState } from "../hooks/useAuditLogs";
import AuditFilters from "../components/audit/AuditFilters";
import AuditTableDesktop from "../components/audit/AuditTableDesktop";
import AuditCardMobile from "../components/audit/AuditCardMobile";

/** गतिविधि अभिलेख (Audit Logs): read-only; Admin/HOD। RLS ले दायरा तोक्छ। */

const EMPTY: AuditFilterState = { from: "", to: "", action: "" };

export default function AuditLogs() {
  const { tx } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const [filter, setFilter] = useState<AuditFilterState>(EMPTY);
  const a = useAuditLogs(filter);
  const from = a.page * PAGE_SIZE + 1;
  const to = Math.min(a.total, (a.page + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="page-title">{tx("गतिविधि अभिलेख", "Audit logs")}</h1>
        <p className="helper mt-1">{tx("यो केवल पढ्ने दृश्य हो। अभिलेख परिवर्तन वा मेटाउन सकिँदैन।", "Read-only view. Logs cannot be edited or deleted.")}</p>
      </div>

      <AuditFilters filter={filter} onChange={setFilter} />

      {a.error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-text">{tx("अभिलेख लोड गर्न सकिएन।", "Could not load logs.")} <span className="helper text-rose-600">{a.error}</span></p>
          </div>
          <button type="button" onClick={() => void a.reload()} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button>
        </div>
      )}

      {a.loading && a.rows.length === 0 && <div className="card space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}

      {!a.loading && !a.error && a.rows.length === 0 && (
        <div className="card py-12 text-center"><p className="card-title">{tx("कुनै गतिविधि भेटिएन", "No activity found")}</p><p className="helper mt-1">{tx("फिल्टर परिवर्तन गरेर हेर्नुहोस्।", "Try changing the filters.")}</p></div>
      )}

      {a.rows.length > 0 && (
        <>
          <AuditTableDesktop rows={a.rows} datePref={datePref} />
          <AuditCardMobile rows={a.rows} datePref={datePref} />
          <div className="flex items-center justify-between gap-3">
            <p className="helper num">{tx(`${from}–${to} / ${a.total}`, `${from}–${to} of ${a.total}`)}</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => a.setPage(a.page - 1)} disabled={a.page === 0} className="btn-ghost h-10 w-10 px-0" aria-label={tx("अघिल्लो पृष्ठ", "Previous page")}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
              <button type="button" onClick={() => a.setPage(a.page + 1)} disabled={a.page + 1 >= a.pageCount} className="btn-ghost h-10 w-10 px-0" aria-label={tx("अर्को पृष्ठ", "Next page")}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
