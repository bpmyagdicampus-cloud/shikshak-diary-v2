import { useMemo, useState } from "react";
import { useT } from "../../lib/i18n";
import { adIsoToBs, bsToAdIso } from "../../lib/dates";
import { classifyDay, todayIso, weekdayOf, type CalEvent, type DayKind } from "../../lib/calendarDays";
import { tithiName } from "../../lib/tithi";
import RecordModal from "../common/RecordModal";

/**
 * महिना अनुसार क्यालेन्डर।
 * system="bs": BS महिना (गते १ देखि सुरु), नेपाली महिना नाम र वर्ष।
 * system="ad": AD महिना (१ तारिख देखि सुरु)।
 */

const WEEK: { ne: string; en: string }[] = [
  { ne: "आइत", en: "Sun" }, { ne: "सोम", en: "Mon" }, { ne: "मंगल", en: "Tue" },
  { ne: "बुध", en: "Wed" }, { ne: "बिहि", en: "Thu" }, { ne: "शुक्र", en: "Fri" }, { ne: "शनि", en: "Sat" },
];

const BS_MONTHS: { ne: string; en: string }[] = [
  { ne: "बैशाख", en: "Baisakh" }, { ne: "जेठ", en: "Jestha" }, { ne: "असार", en: "Ashad" },
  { ne: "साउन", en: "Shrawan" }, { ne: "भदौ", en: "Bhadra" }, { ne: "असोज", en: "Ashwin" },
  { ne: "कार्तिक", en: "Kartik" }, { ne: "मंसिर", en: "Mangsir" }, { ne: "पुष", en: "Poush" },
  { ne: "माघ", en: "Magh" }, { ne: "फागुन", en: "Falgun" }, { ne: "चैत", en: "Chaitra" },
];

/* रंग: बिदा=रातो, कार्यक्रम=निलो, नियमित कक्षा=हरियो, साप्ताहिक बिदा=हल्का रातो */
const CELL: Record<DayKind, string> = {
  holiday: "bg-red-500 text-white",
  weekly_off: "bg-red-100 text-red-700",
  event: "bg-blue-500 text-white",
  class: "bg-emerald-500 text-white",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** ISO मितिमा दिन थप्ने */
function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}

/** दुई ISO मितिबीचको दिन */
function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

/** BS महिनाको गते संख्या (अर्को महिनाको १ गते - यो महिनाको १ गते) */
function bsMonthLength(y: number, m: number): number {
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  try {
    return diffDays(bsToAdIso(y, m, 1), bsToAdIso(ny, nm, 1));
  } catch {
    return 30;
  }
}

interface Cell { iso: string; primary: number; secondary: number; kind: DayKind; title: string; isToday: boolean; isSat: boolean; eventCount: number; firstTitle: string }

export interface CalendarGridProps {
  events: CalEvent[];
  weeklyOff: number[];
  system: "bs" | "ad";
  onDayClick?: (iso: string) => void;
}

export default function CalendarGrid({ events, weeklyOff, system, onDayClick }: CalendarGridProps) {
  const { tx, lang } = useT();
  const today = todayIso();

  // हालको महिना: BS वा AD अनुसार
  const [ym, setYm] = useState<{ y: number; m: number }>(() => {
    if (system === "bs") {
      const [y, m] = adIsoToBs(today).split("-").map(Number);
      return { y, m };
    }
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  });

  const { cells, leading, label } = useMemo(() => {
    let firstIso: string;
    let days: number;
    let title: string;
    if (system === "bs") {
      firstIso = bsToAdIso(ym.y, ym.m, 1);
      days = bsMonthLength(ym.y, ym.m);
      const nm = BS_MONTHS[ym.m - 1];
      title = `${lang === "ne" ? nm.ne : nm.en} ${ym.y}`;
    } else {
      firstIso = `${ym.y}-${pad(ym.m)}-01`;
      days = new Date(ym.y, ym.m, 0).getDate();
      title = new Date(ym.y, ym.m - 1, 1).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-US", { year: "numeric", month: "long" });
    }
    const out: Cell[] = [];
    for (let i = 0; i < days; i++) {
      const iso = addDays(firstIso, i);
      const info = classifyDay(iso, weeklyOff, events);
      const bs = adIsoToBs(iso).split("-").map(Number);
      const ad = Number(iso.slice(8, 10));
      out.push({
        iso,
        primary: system === "bs" ? bs[2] : ad,
        secondary: system === "bs" ? ad : bs[2],
        kind: info.kind,
        title: info.events.map((e) => e.title).join(", "),
        isToday: iso === today,
        isSat: weekdayOf(iso) === 6,
        eventCount: info.events.length,
        firstTitle: info.events[0]?.title ?? "",
      });
    }
    return { cells: out, leading: weekdayOf(firstIso), label: title };
  }, [ym, system, events, weeklyOff, lang, today]);

  const [picked, setPicked] = useState<string | null>(null);

  const goToday = () => {
    if (system === "bs") {
      const [y, m] = adIsoToBs(today).split("-").map(Number);
      setYm({ y, m });
    } else {
      const d = new Date();
      setYm({ y: d.getFullYear(), m: d.getMonth() + 1 });
    }
  };

  const step = (delta: number) =>
    setYm((cur) => {
      if (system === "bs") {
        let m = cur.m + delta;
        let y = cur.y;
        while (m < 1) { m += 12; y -= 1; }
        while (m > 12) { m -= 12; y += 1; }
        return { y, m };
      }
      const d = new Date(cur.y, cur.m - 1 + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() + 1 };
    });

  const legend: { kind: DayKind; ne: string; en: string }[] = [
    { kind: "holiday", ne: "पठनपाठन बन्द", en: "No teaching" },
    { kind: "event", ne: "कार्यक्रम", en: "Event" },
    { kind: "class", ne: "नियमित कक्षा", en: "Regular class" },
    { kind: "weekly_off", ne: "साप्ताहिक बिदा", en: "Weekly off" },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" className="rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50" onClick={() => step(-1)} aria-label={tx("अघिल्लो महिना", "Previous month")}>‹</button>
          <button type="button" className="rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50" onClick={() => step(1)} aria-label={tx("अर्को महिना", "Next month")}>›</button>
        </div>
        <div className="text-base font-semibold text-slate-900">{label}</div>
        <button type="button" className="rounded-md bg-brand px-3 py-1 text-sm font-semibold text-white hover:opacity-90" onClick={goToday}>{tx("आज", "Today")}</button>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
        {WEEK.map((w) => <div key={w.en} className="py-1">{lang === "ne" ? w.ne : w.en}</div>)}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: leading }).map((_, i) => <div key={`lead-${i}`} />)}
        {cells.map((c) => (
          <button
            key={c.iso}
            type="button"
            title={c.title || undefined}
            onClick={() => { setPicked(c.iso); onDayClick?.(c.iso); }}
            className={`relative flex h-16 flex-col items-center justify-center overflow-hidden rounded-md px-1 text-xs transition hover:opacity-90 sm:h-20 ${CELL[classifyDay(c.iso, weeklyOff, events).kind]} ${c.isToday ? "ring-2 ring-brand ring-offset-1" : ""} ${c.isSat && classifyDay(c.iso, weeklyOff, events).kind === "weekly_off" ? "font-bold" : ""}`}
          >
            <span className="text-sm font-bold leading-none">{c.primary}</span>
            <span className="mt-0.5 text-[10px] leading-none opacity-80">{c.secondary}</span>
            <span className="mt-0.5 max-w-full truncate text-[9px] leading-none opacity-90">{tithiName(c.iso, lang)}</span>
            {c.eventCount > 0 && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-white" title={c.firstTitle} />}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-slate-600">
        {legend.map((l) => (
          <span key={l.kind} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded ${CELL[l.kind]}`} />
            {tx(l.ne, l.en)}
          </span>
        ))}
      </div>
      {picked && (() => {
        const info = classifyDay(picked, weeklyOff, events);
        const bs = adIsoToBs(picked).split("-").map(Number);
        const bsName = BS_MONTHS[bs[1] - 1];
        const dt = new Date(picked + "T00:00:00");
        return (
          <RecordModal
            open
            title={tx("दिनको विवरण", "Day details")}
            onClose={() => setPicked(null)}
            viewContent={
              <div className="space-y-4">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div><dt className="text-xs text-slate-500">{tx("BS मिति", "BS date")}</dt><dd className="font-semibold">{bs[2]} {lang === "ne" ? bsName.ne : bsName.en} {bs[0]}</dd></div>
                  <div><dt className="text-xs text-slate-500">{tx("AD मिति", "AD date")}</dt><dd className="font-semibold">{picked}</dd></div>
                  <div><dt className="text-xs text-slate-500">{tx("बार", "Weekday")}</dt><dd>{dt.toLocaleDateString(lang === "ne" ? "ne-NP" : "en-US", { weekday: "long" })}</dd></div>
                  <div><dt className="text-xs text-slate-500">{tx("तिथी", "Tithi")}</dt><dd>{tithiName(picked, lang)}</dd></div>
                </dl>
                <div>
                  <div className="mb-2 text-sm font-semibold">{tx("कार्यक्रम", "Events")}</div>
                  {info.events.length === 0 && <p className="text-sm text-slate-500">{tx("यस दिन कुनै विशेष कार्यक्रम तोकिएको छैन।", "No special event is scheduled for this day.")}</p>}
                  <ul className="space-y-2">
                    {info.events.map((e) => (
                      <li key={e.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="font-medium">{e.title}</div>
                        <div className="text-xs text-slate-500">
                          {e.eventType} · {e.teachingOff ? tx("पठनपाठन बन्द", "No teaching") : tx("पठनपाठन चालू", "Teaching on")} · {e.campusOpen ? tx("कार्यालय खुला", "Office open") : tx("कार्यालय बन्द", "Office closed")}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            }
          />
        );
      })()}

      <p className="text-xs text-slate-500">
        {system === "bs"
          ? tx("ठूलो अङ्क: BS गते · सानो अङ्क: AD गते", "Large: BS day · Small: AD day")
          : tx("ठूलो अङ्क: AD गते · सानो अङ्क: BS गते", "Large: AD day · Small: BS day")}
      </p>
    </div>
  );
}
