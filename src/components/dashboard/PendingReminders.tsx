import { useNavigate } from "react-router-dom";
import { BellRing, Clock } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import { useAuthStore } from "../../lib/store";
import type { PendingReminder } from "../../hooks/usePendingReminders";

/** गृहपृष्ठमा बाँकी रिमाइन्डर: समय नाघेको रातो, बाँकी अम्बर। क्लिक गर्दा नोट खुल्छ। */
export default function PendingReminders({ items, loading }: { items: PendingReminder[]; loading: boolean }) {
  const { tx } = useT();
  const navigate = useNavigate();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const today = todayIso();
  if (loading && items.length === 0) return <div className="skeleton h-24 w-full" />;
  if (items.length === 0) return null;
  return (
    <section className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 shadow-sm sm:p-5" aria-label={tx("बाँकी रिमाइन्डर", "Pending reminders")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-amber-900"><BellRing className="h-5 w-5" aria-hidden="true" />{tx("बाँकी रिमाइन्डर", "Pending reminders")} <span className="num">({items.length})</span></h2>
        <button type="button" onClick={() => navigate("/records?tab=notes")} className="text-sm font-medium text-amber-900 underline underline-offset-4">{tx("सबै हेर्नुहोस्", "View all")}</button>
      </div>
      <ul className="space-y-2">
        {items.slice(0, 5).map((r) => {
          const overdue = r.date < today;
          return (
            <li key={r.id}>
              <button type="button" onClick={() => navigate("/records?tab=notes")} className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 text-left shadow-sm hover:bg-amber-100/60">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{r.title}</span>
                  <span className={`helper num ${overdue ? "text-rose-600" : ""}`}>{displayDate(r.date, datePref)}</span>
                </span>
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${overdue ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800"}`}>
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />{r.remindTime ?? (overdue ? tx("नाघेको", "Overdue") : tx("बाँकी", "Pending"))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
