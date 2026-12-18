import { CalendarDays, School, Clock, BookOpenCheck, Phone, Mail, Globe } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import { useAuthStore } from "../../lib/store";
import type { CampusInfo, TodayClass, ClassProgressRow, UpcomingEvent } from "../../hooks/useHomeExtras";
import EmptyState from "../common/EmptyState";

/** गृहपृष्ठका कार्डहरू: क्याम्पस कार्ड, आजका कक्षा, कक्षा प्रगति, आगामी कार्यक्रम */

export function CampusCard({ info, greeting, dateBs }: { info: CampusInfo | null; greeting: string; dateBs: string }) {
  const { tx, pick } = useT();
  const name = info ? pick(info.name, info.nameEn) : "";
  const address = info ? pick(info.address, info.addressEn) : "";
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="h-1.5 bg-gradient-to-r from-indigo-600 via-violet-500 to-indigo-400" />
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {info?.logoUrl ? <img src={info.logoUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1" /> : <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><School className="h-9 w-9" aria-hidden="true" /></span>}
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold leading-tight sm:text-2xl">{name || tx("क्याम्पस", "Campus")}</h1>
            {address && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{address}</p>}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
              {info?.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" /><span className="num">{info.phone}</span></span>}
              {info?.email && <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" /><span className="break-all">{info.email}</span></span>}
              {info?.website && <span className="inline-flex items-center gap-1.5"><Globe className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" /><span className="break-all">{info.website}</span></span>}
            </div>
          </div>
        </div>
        <div className="w-full rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 px-5 py-4 text-white shadow-md sm:w-auto sm:min-w-[14rem]">
          <p className="text-sm text-indigo-100">{greeting}</p>
          <p className="mt-0.5 text-lg font-semibold">{dateBs}</p>
        </div>
      </div>
    </section>
  );
}

export function TodayClassesCard({ items, loading }: { items: TodayClass[]; loading: boolean }) {
  const { tx } = useT();
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><Clock className="h-5 w-5 text-indigo-600" aria-hidden="true" />{tx("आजको कक्षा डायरी", "Today's class diary")}</h2>
      {loading && items.length === 0 ? <div className="skeleton h-16 w-full" /> : items.length === 0 ? (
        <EmptyState compact title={tx("आज अहिलेसम्म डायरी लेखिएको छैन", "No diary entries today yet")} hint={tx("\"नयाँ डायरी\" बाट आजको कक्षा दर्ता गर्नुहोस्।", "Use \"New diary\" to record today's class.")} />
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{c.label}</p><p className="truncate text-xs text-slate-500">{c.topic || "—"}</p></div>
              <span className="badge badge-neutral num shrink-0">{c.lh} LH</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ClassProgressCard({ rows, loading }: { rows: ClassProgressRow[]; loading: boolean }) {
  const { tx } = useT();
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><BookOpenCheck className="h-5 w-5 text-indigo-600" aria-hidden="true" />{tx("कक्षा प्रगति", "Class progress")}</h2>
      {loading && rows.length === 0 ? <div className="skeleton h-24 w-full" /> : rows.length === 0 ? (
        <EmptyState compact title={tx("तोकिएको कक्षा-विषय छैन", "No class-subjects assigned")} hint={tx("Setup → विषय बाट शिक्षकलाई कक्षा-विषय तोक्नुहोस्।", "Assign class-subjects to teachers from Setup → Subjects.")} />
      ) : (
        <ul className="space-y-4">
          {rows.map((r) => {
            const pct = r.planned > 0 ? Math.min(100, Math.round((r.done / r.planned) * 100)) : 0;
            return (
              <li key={r.id}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium">{r.label}</span>
                  <span className="num shrink-0 text-slate-500">{r.done} / {r.planned} LH · <b className="text-slate-900 dark:text-slate-100">{pct}%</b></span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const EVENT_TONE: Record<string, string> = {
  holiday: "bg-rose-50 text-rose-700 ring-rose-200", exam: "bg-amber-50 text-amber-800 ring-amber-200",
  event: "bg-violet-50 text-violet-700 ring-violet-200", campus: "bg-indigo-50 text-indigo-700 ring-indigo-200",
};

export function UpcomingEventsCard({ items }: { items: UpcomingEvent[] }) {
  const { tx } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><CalendarDays className="h-5 w-5 text-indigo-600" aria-hidden="true" />{tx("आगामी कार्यक्रम र बिदा", "Upcoming events & holidays")}</h2>
      {items.length === 0 ? <EmptyState compact title={tx("आगामी ३० दिनमा कार्यक्रम छैन", "No events in the next 30 days")} /> : (
        <ul className="space-y-2.5">
          {items.map((e) => (
            <li key={e.id} className="flex items-start gap-3">
              <span className={`mt-0.5 shrink-0 rounded-md px-2 py-1 text-xs font-semibold ring-1 num ${EVENT_TONE[e.type] ?? EVENT_TONE.campus}`}>{displayDate(e.date, datePref).slice(-2)}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{e.title}</p>
                <p className="helper num">{displayDate(e.date, datePref)}{e.endDate && e.endDate !== e.date ? ` – ${displayDate(e.endDate, datePref)}` : ""}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
