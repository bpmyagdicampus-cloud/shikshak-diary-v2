import { CalendarDays, School, Clock, BookOpenCheck, Phone, Mail, Globe, Sun, Sunset, Moon, Sparkles, Cloud, CloudRain, CloudLightning, CloudFog, MapPin } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate, toNepaliDigits, formatSkyBsDate, formatSkyAdDate } from "../../lib/dates";
import { useAuthStore } from "../../lib/store";
import type { CampusInfo, TodayClass, ClassProgressRow, UpcomingEvent } from "../../hooks/useHomeExtras";
import type { LocalWeather } from "../../hooks/useHomeDashboardExtras";
import EmptyState from "../common/EmptyState";

/** गृहपृष्ठका कार्डहरू: क्याम्पस कार्ड (समयअनुसार आकाश), आजका कक्षा, कक्षा प्रगति, आगामी कार्यक्रम */

function getSkyTheme(hour: number) {
  if (hour >= 5 && hour < 12) {
    return {
      key: "morning" as const,
      bg: "bg-gradient-to-br from-sky-400 via-indigo-400 to-amber-300",
      topBar: "from-amber-300 via-sky-400 to-indigo-500",
      dot: "bg-amber-100",
      labelClass: "text-sky-50",
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      key: "afternoon" as const,
      bg: "bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-500",
      topBar: "from-sky-300 via-blue-400 to-indigo-500",
      dot: "bg-yellow-100",
      labelClass: "text-sky-50",
    };
  }
  if (hour >= 17 && hour < 20) {
    return {
      key: "evening" as const,
      bg: "bg-gradient-to-br from-orange-400 via-rose-400 to-purple-600",
      topBar: "from-orange-300 via-rose-400 to-purple-600",
      dot: "bg-amber-100",
      labelClass: "text-orange-50",
    };
  }
  return {
    key: "night" as const,
    bg: "bg-gradient-to-br from-slate-700 via-indigo-800 to-violet-800",
    topBar: "from-slate-600 via-indigo-600 to-violet-600",
    dot: "bg-indigo-200",
    labelClass: "text-indigo-100",
  };
}

function WeatherIcon({ code }: { code: number }) {
  const cls = "h-3.5 w-3.5 text-white/95";
  if (code >= 95) return <CloudLightning className={cls} aria-hidden="true" />;
  if (code >= 51 && code <= 82) return <CloudRain className={cls} aria-hidden="true" />;
  if (code === 45 || code === 48) return <CloudFog className={cls} aria-hidden="true" />;
  if (code >= 1 && code <= 3) return <Cloud className={cls} aria-hidden="true" />;
  return <Sun className={cls} aria-hidden="true" />;
}

export function CampusCard({
  info,
  userName,
  greeting,
  dateBs,
  dateAd,
  hour = new Date().getHours(),
  weather = null,
}: {
  info: CampusInfo | null;
  userName?: string;
  greeting: string;
  dateBs: string;
  dateAd?: string;
  hour?: number;
  weather?: LocalWeather | null;
}) {
  const { tx, pick, lang } = useT();
  const bsShown = /^\d{4}-\d{2}-\d{2}$/.test(dateAd ?? "") ? formatSkyBsDate(dateAd as string, lang) : (lang === "ne" ? toNepaliDigits(dateBs) : dateBs);
  const adShown = /^\d{4}-\d{2}-\d{2}$/.test(dateAd ?? "") ? formatSkyAdDate(dateAd as string) : (dateAd ?? "");
  const weekdayIdx = /^\d{4}-\d{2}-\d{2}$/.test(dateAd ?? "") ? new Date(`${dateAd}T00:00:00`).getDay() : new Date().getDay();
  const weekdaysNe = ["\u0906\u0907\u0924\u092c\u093e\u0930", "\u0938\u094b\u092e\u092c\u093e\u0930", "\u092e\u0902\u0917\u0932\u092c\u093e\u0930", "\u092c\u0941\u0927\u092c\u093e\u0930", "\u092c\u093f\u0939\u0940\u092c\u093e\u0930", "\u0936\u0941\u0915\u094d\u0930\u092c\u093e\u0930", "\u0936\u0928\u093f\u092c\u093e\u0930"];
  const weekdaysEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const weekdayShown = lang === "ne" ? weekdaysNe[weekdayIdx] : weekdaysEn[weekdayIdx];
  const tempShown = weather ? (lang === "ne" ? `${toNepaliDigits(weather.tempC)}°C` : `${weather.tempC}°C`) : "";
  const name = info ? pick(info.name, info.nameEn) : "";
  const address = info ? pick(info.address, info.addressEn) : "";
  const sky = getSkyTheme(hour);
  const displayFullName = (userName ?? "").trim();
  const nameSize = displayFullName.length > 26 ? "text-sm" : displayFullName.length > 18 ? "text-base" : "text-lg sm:text-xl";

  return (
    <section className="home-box overflow-hidden bg-white dark:bg-slate-900">
      <div className={`h-1.5 bg-gradient-to-r ${sky.topBar}`} />
      <div className="flex flex-col gap-3.5 p-3.5 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
          {info?.logoUrl ? (
            <img src={info.logoUrl} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-indigo-200/70 bg-white object-contain p-1 sm:h-16 sm:w-16 dark:border-indigo-500/30" />
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 sm:h-16 sm:w-16 dark:bg-indigo-950 dark:text-indigo-300">
              <School className="h-6 w-6 sm:h-8 sm:w-8" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold leading-snug text-slate-900 sm:text-xl dark:text-slate-100">{name || tx("क्याम्पस", "Campus")}</h1>
            {address && <p className="mt-0.5 text-xs text-slate-600 sm:text-sm dark:text-slate-300">{address}</p>}
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-slate-600 sm:text-xs dark:text-slate-300">
              {info?.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" /><span className="num">{info.phone}</span></span>}
              {info?.email && <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" /><span className="break-words">{info.email}</span></span>}
              {info?.website && <span className="inline-flex items-center gap-1"><Globe className="h-3 w-3 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" /><span className="break-words">{info.website}</span></span>}
            </div>
          </div>
        </div>

        {/* Time-of-day animated sky greeting & date box (शुभ प्रभात सँगै प्रयोगकर्ताको पहिलो नाम) */}
        <div className={`relative w-full overflow-hidden rounded-xl ${sky.bg} px-4 py-3.5 text-white shadow-lg ring-1 ring-white/25 sm:w-auto sm:min-w-[16rem] sm:px-5 sm:py-4`}>
          {/* Decorative sky sparkles / stars */}
          <span aria-hidden="true" className="sky-twinkle pointer-events-none absolute right-3 top-2.5 h-1.5 w-1.5 rounded-full bg-white/90 shadow-[0_0_8px_#fff]" />
          <span aria-hidden="true" className="sky-twinkle-slow pointer-events-none absolute right-10 top-6 h-1 w-1 rounded-full bg-white/80 shadow-[0_0_6px_#fff]" />
          <span aria-hidden="true" className="sky-twinkle pointer-events-none absolute bottom-3 right-6 h-1.5 w-1.5 rounded-full bg-white/75 shadow-[0_0_8px_#fff]" />
          {sky.key === "night" && (
            <>
              <span aria-hidden="true" className="sky-twinkle-slow pointer-events-none absolute left-14 top-2 h-1 w-1 rounded-full bg-indigo-100/90" />
              <span aria-hidden="true" className="sky-twinkle pointer-events-none absolute bottom-2 left-20 h-1 w-1 rounded-full bg-white/70" />
            </>
          )}
          <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-white/15 blur-xl" />

          <div className="relative z-10 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className={`flex items-center gap-1.5 text-xs font-medium ${sky.labelClass}`}>
                <span className={`sky-dot-blink inline-block h-2 w-2 shrink-0 rounded-full ${sky.dot}`} aria-hidden="true" />
                <span className="sky-glow-text">{greeting}{displayFullName ? "," : ""}</span>
              </p>
              {displayFullName && (
                <p title={displayFullName} className={`sky-glow-text mt-0.5 break-words font-extrabold leading-snug tracking-tight text-white ${nameSize}`}>
                  {displayFullName}
                </p>
              )}
            </div>
            {sky.key === "morning" && <Sun className="mt-0.5 h-4 w-4 shrink-0 text-amber-200 sky-glow-text" aria-hidden="true" />}
            {sky.key === "afternoon" && <Sun className="mt-0.5 h-4 w-4 shrink-0 text-yellow-200 sky-glow-text" aria-hidden="true" />}
            {sky.key === "evening" && <Sunset className="mt-0.5 h-4 w-4 shrink-0 text-amber-200 sky-glow-text" aria-hidden="true" />}
            {sky.key === "night" && <Moon className="mt-0.5 h-4 w-4 shrink-0 text-indigo-200 sky-glow-text" aria-hidden="true" />}
          </div>
          <p className="sky-glow-text relative z-10 mt-1.5 flex items-baseline gap-1.5 whitespace-nowrap text-sm font-bold tracking-wide num sm:text-[15.5px]">
            <span>{bsShown}</span>
            <span className="opacity-70">·</span>
            <span className="text-[12.5px] font-semibold opacity-95 sm:text-[13.5px]">{weekdayShown}</span>
          </p>
          {dateAd && (
            <p className="relative z-10 mt-0.5 flex items-center gap-1 text-[11px] text-white/80 num">
              <Sparkles className="h-3 w-3 opacity-80" aria-hidden="true" />
              <span>{adShown}</span>
            </p>
          )}
          {weather && (
            <div className="relative z-10 mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium text-white/95 backdrop-blur-sm">
              <WeatherIcon code={weather.weatherCode} />
              <span className="num font-semibold">{tempShown}</span>
              <span className="opacity-70">·</span>
              <MapPin className="h-3 w-3 opacity-80" aria-hidden="true" />
              <span className="max-w-[7.5rem] truncate">{weather.place}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function TodayClassesCard({ items, loading }: { items: TodayClass[]; loading: boolean }) {
  const { tx } = useT();
  return (
    <section className="home-box bg-white p-5 dark:bg-slate-900">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><Clock className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{tx("आजको कक्षा डायरी", "Today's class diary")}</h2>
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
    <section className="home-box bg-white p-5 lg:col-span-2 dark:bg-slate-900">
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold"><BookOpenCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{tx("कक्षा प्रगति", "Class progress")}</h2>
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
  holiday: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800",
  exam: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800",
  event: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-800",
  campus: "bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800",
};

export function UpcomingEventsCard({ items }: { items: UpcomingEvent[] }) {
  const { tx } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  return (
    <section className="home-box bg-white p-5 dark:bg-slate-900">
      <h2 className="mb-3 flex items-center gap-2 text-base font-semibold"><CalendarDays className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />{tx("आगामी कार्यक्रम र बिदा", "Upcoming events & holidays")}</h2>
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
