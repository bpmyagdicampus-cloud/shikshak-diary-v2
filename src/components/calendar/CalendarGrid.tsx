import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../../lib/i18n";
import { X } from "lucide-react";
import { adIsoToBs, bsToAdIso, toNepaliDigits } from "../../lib/dates";
import { addDays, daysBetween, todayIso, weekdayOf, type CalEvent } from "../../lib/calendarDays";
import { tithiName } from "../../lib/tithi";
import CalendarAgenda from "./CalendarAgenda";
import { CELL_CLS, LEGEND, toneOf, type Tone, BS_MONTHS, WEEK } from "./calendarTones";

/**
 * क्यालेन्डर (UI_RULES §४):
 * - Desktop: स्थिर उचाइको सेल, BS गते ठूलो, AD सानो, तिथी मधुरो, र कार्यक्रमका नाम।
 * - Mobile: Agenda (कार्यक्रम/बिदा भएका दिन मात्र)।
 * रङ: बिदा=Rose, परीक्षा=Amber, विभागीय=Violet, मुख्य कार्यक्रम=Indigo, साप्ताहिक बिदा=हल्का।
 */

export interface CalendarGridProps {
  events: CalEvent[];
  weeklyOff: number[];
  system: "bs" | "ad";
  compact?: boolean;
}

interface Cell { iso: string; primary: number; secondary: number; tone: Tone; events: CalEvent[]; weekly: boolean }

export default function CalendarGrid({ events, weeklyOff, system, compact = false }: CalendarGridProps) {
  const { tx, lang } = useT();
  const today = todayIso();
  const [ym, setYm] = useState<{ y: number; m: number }>(() => {
    if (system === "bs") {
      const [y, m] = adIsoToBs(today).split("-").map(Number);
      return { y, m };
    }
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() + 1 };
  });
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (!picked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPicked(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked]);

  const { cells, leading, label, subLabel, monthIsos } = useMemo(() => {
    let firstIso: string;
    let days: number;
    let title: string;
    if (system === "bs") {
      firstIso = bsToAdIso(ym.y, ym.m, 1);
      const ny = ym.m === 12 ? ym.y + 1 : ym.y;
      const nm = ym.m === 12 ? 1 : ym.m + 1;
      const nextIso = bsToAdIso(ny, nm, 1);
      days = daysBetween(firstIso, nextIso);
      const nmObj = BS_MONTHS[ym.m - 1];
      title = `${lang === "ne" ? nmObj.ne : nmObj.en} ${lang === "ne" ? toNepaliDigits(ym.y) : ym.y}`;
    } else {
      firstIso = `${ym.y}-${String(ym.m).padStart(2, "0")}-01`;
      days = new Date(ym.y, ym.m, 0).getDate();
      title = new Date(ym.y, ym.m - 1, 1).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-US", { year: "numeric", month: "long" });
    }
    const out: Cell[] = [];
    const isos: string[] = [];
    for (let i = 0; i < days; i++) {
      const iso = addDays(firstIso, i);
      isos.push(iso);
      const covering = events.filter((e) => iso >= e.startDate && iso <= (e.endDate ?? e.startDate));
      const weekly = weeklyOff.includes(weekdayOf(iso));
      const bs = adIsoToBs(iso).split("-").map(Number);
      out.push({
        iso,
        primary: system === "bs" ? bs[2] : Number(iso.slice(8, 10)),
        secondary: system === "bs" ? Number(iso.slice(8, 10)) : bs[2],
        tone: toneOf(covering, weekly),
        events: covering,
        weekly,
      });
    }
    const AD_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    let rangeSub = "";
    if (isos.length > 0) {
      const f = isos[0];
      const l = isos[isos.length - 1];
      const fy = f.slice(0, 4);
      const fm = AD_SHORT[Number(f.slice(5, 7)) - 1];
      const ly = l.slice(0, 4);
      const lm = AD_SHORT[Number(l.slice(5, 7)) - 1];
      if (system === "bs") {
        rangeSub = fm === lm && fy === ly ? `${fm} ${fy}` : `${fm} ${fy} / ${lm} ${ly}`;
      } else {
        const fb = adIsoToBs(f).split("-").map(Number);
        const lb = adIsoToBs(l).split("-").map(Number);
        const fn = lang === "ne" ? BS_MONTHS[fb[1] - 1].ne : BS_MONTHS[fb[1] - 1].en;
        const ln = lang === "ne" ? BS_MONTHS[lb[1] - 1].ne : BS_MONTHS[lb[1] - 1].en;
        const fyb = lang === "ne" ? toNepaliDigits(fb[0]) : fb[0];
        const lyb = lang === "ne" ? toNepaliDigits(lb[0]) : lb[0];
        rangeSub = fb[1] === lb[1] && fb[0] === lb[0] ? `${fn} ${fyb}` : `${fn} ${fyb} / ${ln} ${lyb}`;
      }
    }
    return { cells: out, leading: weekdayOf(firstIso), label: title, subLabel: rangeSub, monthIsos: isos };
  }, [ym, system, events, weeklyOff, lang]);

  const step = (d: number) =>
    setYm((cur) => {
      if (system === "bs") {
        let m = cur.m + d;
        let y = cur.y;
        while (m < 1) { m += 12; y -= 1; }
        while (m > 12) { m -= 12; y += 1; }
        return { y, m };
      }
      const dt = new Date(cur.y, cur.m - 1 + d, 1);
      return { y: dt.getFullYear(), m: dt.getMonth() + 1 };
    });

  const goToday = () => {
    if (system === "bs") {
      const [y, m] = adIsoToBs(today).split("-").map(Number);
      setYm({ y, m });
    } else {
      const d = new Date();
      setYm({ y: d.getFullYear(), m: d.getMonth() + 1 });
    }
  };

  const pickedCell = picked ? cells.find((c) => c.iso === picked) ?? null : null;
  const fmtPrimary = (n: number) => (system === "bs" && lang === "ne" ? toNepaliDigits(n) : String(n));
  const fmtSecondary = (n: number) => (system === "ad" && lang === "ne" ? toNepaliDigits(n) : String(n));
  const formatAdPopup = (iso: string) => {
    const [y, m, d] = iso.split("-");
    const dow = weekdayOf(iso);
    const shortDays = [tx("\u0906\u0907\u0924", "Sun"), tx("\u0938\u094b\u092e", "Mon"), tx("\u092e\u0902\u0917\u0932", "Tue"), tx("\u092c\u0941\u0927", "Wed"), tx("\u092c\u093f\u0939\u0940", "Thu"), tx("\u0936\u0941\u0915\u094d\u0930", "Fri"), tx("\u0936\u0928\u093f", "Sat")];
    return `${shortDays[dow] ?? ""} · ${d}/${m}/${y} AD`;
  };
  const formatBsPopupTitle = (iso: string) => {
    const [y, m, d] = adIsoToBs(iso).split("-").map(Number);
    const mo = BS_MONTHS[m - 1];
    if (lang === "ne") return `${mo.ne} ${toNepaliDigits(d)}, ${toNepaliDigits(y)}`;
    return `${mo.en} ${d}, ${y}`;
  };

  return (
    <div className="space-y-4">
      {/* नेभिगेसन */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => step(-1)} aria-label={tx("अघिल्लो महिना", "Previous month")} className="btn-ghost h-10 w-10 px-0">‹</button>
          <button type="button" onClick={() => step(1)} aria-label={tx("अर्को महिना", "Next month")} className="btn-ghost h-10 w-10 px-0">›</button>
        </div>
        <div className="text-center">
        <h2 className="section-title leading-tight">{label}</h2>
        {subLabel && <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">{subLabel}</p>}
      </div>
        <button type="button" onClick={goToday} className="btn h-10 px-4">{tx("आज", "Today")}</button>
      </div>

      {/* Legend (सबै दृश्यमा) */}
      {!compact && (
      <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label={tx("रङ संकेत", "Colour legend")}>
        {LEGEND.map((l) => (
          <li key={l.tone} className="flex items-center gap-1.5 helper">
            <span className={`h-3 w-3 rounded-sm ${l.swatch}`} aria-hidden="true" />
            {lang === "ne" ? l.ne : l.en}
          </li>
        ))}
      </ul>
      )}

      {/* Desktop: ग्रिड */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 gap-1.5 pb-2">
          {WEEK.map((w) => (
            <div key={w.en} className={`text-center text-xs font-semibold uppercase tracking-wider ${w.en === "Sat" ? "text-rose-500" : "text-slate-500"}`}>
              {lang === "ne" ? w.ne : w.en}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: leading }).map((_, i) => <div key={`lead-${i}`} />)}
          {cells.map((c) => {
            const isToday = c.iso === today;
            return (
              <button
                key={c.iso}
                type="button"
                onClick={() => setPicked(c.iso)}
                className={`flex ${compact ? "h-20 p-1.5" : "h-24 p-1.5"} flex-col items-stretch rounded-lg border text-left transition-colors hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring/40 ${CELL_CLS[c.tone]} ${isToday ? "ring-2 ring-brand ring-offset-1 dark:ring-offset-slate-900" : ""}`}
              >
                <span className="flex items-baseline justify-between">
                  <span className={`${compact ? "text-xs" : "text-base"} font-semibold leading-none num`}>{fmtPrimary(c.primary)}</span>
                  <span className="text-[10px] leading-none opacity-70 num">{system === "bs" && (c.primary === 1 || c.secondary === 1) ? `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(c.iso.slice(5,7))-1]} ${fmtSecondary(c.secondary)}` : fmtSecondary(c.secondary)}</span>
                </span>
                <span className={`mt-0.5 truncate leading-tight opacity-80 ${compact ? "text-[10px]" : "text-[11px]"}`}>{tithiName(c.iso, lang)}</span>
                <span className="mt-auto space-y-0.5">
                  {c.events.slice(0, compact ? 1 : 2).map((e) => (
                    <span key={e.id} className={`block truncate font-medium leading-tight ${compact ? "text-[9px]" : "text-[11px]"}`}>{e.title}</span>
                  ))}
                  {c.events.length > (compact ? 1 : 2) && <span className="block text-[9px] opacity-80">+{c.events.length - (compact ? 1 : 2)}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile: सानो ग्रिड क्यालेन्डर + तल Agenda */}
      <div className="space-y-4 md:hidden">
        <div className="rounded-xl border border-indigo-200/80 bg-white p-2.5 shadow-sm dark:border-indigo-500/30 dark:bg-slate-900">
          <div className="grid grid-cols-7 gap-1 pb-1.5">
            {WEEK.map((w) => (
              <div key={w.en} className={`text-center text-[10px] font-semibold ${w.en === "Sat" ? "text-rose-500" : "text-slate-500 dark:text-slate-400"}`}>
                {lang === "ne" ? w.ne : w.en.slice(0, 2)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leading }).map((_, i) => <div key={`m-lead-${i}`} />)}
            {cells.map((c) => {
              const isToday = c.iso === today;
              const dotCls =
                c.tone === "holiday" ? "bg-rose-500" :
                c.tone === "exam" ? "bg-amber-500" :
                c.tone === "dept" ? "bg-violet-500" :
                c.tone === "event" ? "bg-indigo-500" : "";
              return (
                <button
                  key={`m-${c.iso}`}
                  type="button"
                  onClick={() => setPicked(c.iso)}
                  className={`flex h-10 flex-col items-center justify-center rounded-lg border text-center transition ${CELL_CLS[c.tone]} ${isToday ? "ring-2 ring-brand ring-offset-1 dark:ring-offset-slate-900" : ""}`}
                >
                  <span className="text-xs font-semibold leading-none num">{fmtPrimary(c.primary)}</span>
                  {c.events.length > 0 ? (
                    <span className={`mt-1 h-1 w-1 rounded-full ${dotCls || "bg-indigo-500"}`} aria-hidden="true" />
                  ) : (
                    <span className="mt-0.5 text-[8px] leading-none opacity-60 num">{fmtSecondary(c.secondary)}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        {!compact && (
          <CalendarAgenda
            cells={cells.filter((c) => c.events.length > 0)}
            system={system}
            onOpen={(iso) => setPicked(iso)}
            monthIsos={monthIsos}
          />
        )}
      </div>

      <p className="helper">
        {system === "bs" ? tx("ठूलो अङ्क: BS गते · सानो अङ्क: AD गते", "Large: BS day · Small: AD day") : tx("ठूलो अङ्क: AD गते · सानो अङ्क: BS गते", "Large: AD day · Small: BS day")}
      </p>

      {pickedCell &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tx("दिनको विवरण", "Day details")}
            onClick={() => setPicked(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            >
              <button
                type="button"
                onClick={() => setPicked(null)}
                aria-label={tx("बन्द गर्नुहोस्", "Close")}
                className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="pr-8 text-center">
                <h3 className="text-base font-bold text-slate-900 sm:text-lg dark:text-slate-100">
                  {tx("दिनको विवरण", "Day Details")} — {formatBsPopupTitle(pickedCell.iso)}
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-500 num dark:text-slate-400">
                  {formatAdPopup(pickedCell.iso)} · {tithiName(pickedCell.iso, lang)}
                </p>
                {pickedCell.weekly && (
                  <span className="mt-2 inline-flex rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    {tx("साप्ताहिक बिदा", "Weekly off")}
                  </span>
                )}
              </div>

              <div className="mt-4 max-h-[60vh] space-y-2.5 overflow-y-auto border-t border-slate-100 pt-4 dark:border-slate-800">
                {pickedCell.events.length === 0 ? (
                  <p className="py-2 text-sm text-slate-600 dark:text-slate-400">
                    {tx("यस दिन कुनै विशेष कार्यक्रम तोकिएको छैन।", "No special event is scheduled for this day.")}
                  </p>
                ) : (
                  pickedCell.events.map((e) => {
                    const t = toneOf([e], false);
                    return (
                      <div key={e.id} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/70">
                        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${t === "holiday" ? "bg-rose-500" : t === "exam" ? "bg-amber-400" : t === "dept" ? "bg-violet-500" : "bg-indigo-600"}`} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{e.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {e.teachingOff ? tx("पठनपाठन बन्द", "No teaching") : tx("पठनपाठन चालू", "Teaching on")}
                            {e.campusOpen ? ` · ${tx("कार्यालय खुला", "Office open")}` : ""}
                          </p>
                          {e.description && <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{e.description}</p>}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export type { Tone };
