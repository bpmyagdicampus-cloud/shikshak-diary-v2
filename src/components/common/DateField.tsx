import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { adIsoToBs, bsToAdIso } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";

/**
 * मिति फिल्ड: yy/mm/dd मा लेख्ने वा क्यालेन्डरबाट छान्ने।
 * प्रयोगकर्ताको मिति छनोट अनुसार: BS (नेपाली) वा AD (अंग्रेजी) क्यालेन्डर।
 * value/onChange सधैँ AD ISO (YYYY-MM-DD) मा।
 */

const BS_MONTHS: { ne: string; en: string }[] = [
  { ne: "बैशाख", en: "Baisakh" }, { ne: "जेठ", en: "Jestha" }, { ne: "असार", en: "Ashad" }, { ne: "साउन", en: "Shrawan" },
  { ne: "भदौ", en: "Bhadra" }, { ne: "असोज", en: "Ashwin" }, { ne: "कार्तिक", en: "Kartik" }, { ne: "मंसिर", en: "Mangsir" },
  { ne: "पुष", en: "Poush" }, { ne: "माघ", en: "Magh" }, { ne: "फागुन", en: "Falgun" }, { ne: "चैत", en: "Chaitra" },
];
const AD_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const pad = (n: number) => String(n).padStart(2, "0");

type Parts = { y: number; m: number; d: number };

/** AD ISO → calendar parts (BS वा AD अनुसार) */
function partsOf(iso: string, cal: "bs" | "ad"): Parts | null {
  if (!iso) return null;
  if (cal === "bs") {
    const [y, m, d] = adIsoToBs(iso).split("-").map(Number);
    return { y, m, d };
  }
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

/** calendar parts → AD ISO; अवैध भए "" */
function isoOf(p: Parts, cal: "bs" | "ad"): string {
  try {
    if (cal === "bs") {
      const iso = bsToAdIso(p.y, p.m, p.d);
      return adIsoToBs(iso) === `${p.y}-${pad(p.m)}-${pad(p.d)}` ? iso : "";
    }
    const iso = `${p.y}-${pad(p.m)}-${pad(p.d)}`;
    const dt = new Date(`${iso}T00:00:00`);
    return dt.getFullYear() === p.y && dt.getMonth() + 1 === p.m && dt.getDate() === p.d ? iso : "";
  } catch {
    return "";
  }
}

/** calendar महिनाका दिन संख्या र पहिलो दिनको weekday (Sun=0) */
function monthGrid(p: Parts, cal: "bs" | "ad"): { days: number; startDow: number; firstIso: string } {
  if (cal === "bs") {
    const first = bsToAdIso(p.y, p.m, 1);
    const nextY = p.m === 12 ? p.y + 1 : p.y;
    const nextM = p.m === 12 ? 1 : p.m + 1;
    const next = bsToAdIso(nextY, nextM, 1);
    const days = Math.round((new Date(`${next}T00:00:00`).getTime() - new Date(`${first}T00:00:00`).getTime()) / 86400000);
    return { days, startDow: new Date(`${first}T00:00:00`).getDay(), firstIso: first };
  }
  const first = `${p.y}-${pad(p.m)}-01`;
  const days = new Date(p.y, p.m, 0).getDate();
  return { days, startDow: new Date(`${first}T00:00:00`).getDay(), firstIso: first };
}

/** "yy/mm/dd" वा "yyyy/mm/dd" (/ वा - सँग) बुझ्ने */
function parseTyped(s: string, cal: "bs" | "ad"): string | null {
  const m = s.trim().match(/^(\d{2}|\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return null;
  let y = Number(m[1]);
  if (y < 100) y += 2000;
  const iso = isoOf({ y, m: Number(m[2]), d: Number(m[3]) }, cal);
  return iso || null;
}

export function formatYyMmDd(iso: string, cal: "bs" | "ad"): string {
  const p = partsOf(iso, cal);
  if (!p) return "";
  return `${pad(p.y % 100)}/${pad(p.m)}/${pad(p.d)}`;
}

interface Props {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  id?: string;
  disabled?: boolean;
}

export default function DateField({ label, value, onChange, id, disabled }: Props) {
  const { tx, lang } = useT();
  const cal = useAuthStore((s) => (s.profile?.datePref === "ad" ? "ad" : "bs")) as "bs" | "ad";
  const [text, setText] = useState(() => formatYyMmDd(value, cal));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<Parts>(() => partsOf(value, cal) ?? partsOf(todayIso(), cal)!);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setText(formatYyMmDd(value, cal)); }, [value, cal]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const selected = partsOf(value, cal);
  const grid = useMemo(() => monthGrid(view, cal), [view, cal]);
  const todayP = partsOf(todayIso(), cal);
  const monthName = cal === "bs" ? (lang === "ne" ? BS_MONTHS[view.m - 1].ne : BS_MONTHS[view.m - 1].en) : AD_EN[view.m - 1];
  const weekdays = [
    { ne: "आइत", en: "Sun" }, { ne: "सोम", en: "Mon" }, { ne: "मंगल", en: "Tue" }, { ne: "बुध", en: "Wed" },
    { ne: "बिहि", en: "Thu" }, { ne: "शुक्र", en: "Fri" }, { ne: "शनि", en: "Sat" },
  ].map((w) => (lang === "ne" ? w.ne : w.en));

  const shift = (delta: number) => {
    setView((v) => {
      let m = v.m + delta;
      let y = v.y;
      while (m > 12) { m -= 12; y++; }
      while (m < 1) { m += 12; y--; }
      return { y, m, d: 1 };
    });
  };

  const commitText = () => {
    if (!text.trim()) return onChange("");
    const iso = parseTyped(text, cal);
    if (iso) onChange(iso);
    else setText(formatYyMmDd(value, cal));
  };

  return (
    <div ref={ref} className="relative">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      <div className="flex items-stretch">
        <input id={id} disabled={disabled} inputMode="numeric" placeholder="yy/mm/dd" value={text}
          onChange={(e) => setText(e.target.value)} onBlur={commitText} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitText(); } }}
          className="h-11 w-full rounded-l-lg border border-r-0 border-slate-300 bg-white px-3 text-sm num outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950" />
        <button type="button" disabled={disabled} onClick={() => { setView(selected ?? todayP!); setOpen((v) => !v); }} aria-label={tx("क्यालेन्डर खोल्नुहोस्", "Open calendar")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-r-lg border border-slate-300 bg-slate-50 text-indigo-600 hover:bg-indigo-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900">
          <CalendarDays className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{cal === "bs" ? tx("नेपाली (BS) मिति", "Nepali (BS) date") : tx("English (AD) date", "English (AD) date")} · yy/mm/dd</p>

      {open && (
        <div className="absolute left-0 top-full z-[70] mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900" role="dialog" aria-label={label}>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={tx("अघिल्लो महिना", "Previous month")}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
            <span className="text-sm font-semibold">{monthName} {view.y}</span>
            <button type="button" onClick={() => shift(1)} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={tx("अर्को महिना", "Next month")}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500">{weekdays.map((w) => <span key={w}>{w}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {Array.from({ length: grid.startDow }).map((_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: grid.days }).map((_, i) => {
              const d = i + 1;
              const iso = isoOf({ y: view.y, m: view.m, d }, cal);
              const isSel = !!selected && selected.y === view.y && selected.m === view.m && selected.d === d;
              const isToday = !!todayP && todayP.y === view.y && todayP.m === view.m && todayP.d === d;
              return (
                <button key={d} type="button" disabled={!iso} onClick={() => { onChange(iso); setOpen(false); }}
                  className={`h-8 rounded-md text-sm num ${isSel ? "bg-indigo-600 font-semibold text-white" : isToday ? "ring-1 ring-indigo-400 text-indigo-700 dark:text-indigo-300" : "hover:bg-indigo-50 dark:hover:bg-slate-800"}`}>
                  {lang === "ne" && cal === "bs" ? d.toLocaleString("ne-NP") : d}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex justify-between text-xs">
            <button type="button" className="text-indigo-600 hover:underline" onClick={() => { onChange(todayIso()); setOpen(false); }}>{tx("आज", "Today")}</button>
            <button type="button" className="text-slate-500 hover:underline" onClick={() => { onChange(""); setOpen(false); }}>{tx("खाली", "Clear")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
