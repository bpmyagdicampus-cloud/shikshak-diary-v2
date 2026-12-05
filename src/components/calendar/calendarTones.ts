import { adIsoToBs } from "../../lib/dates";
import type { CalEvent } from "../../lib/calendarDays";

/** क्यालेन्डर रङ नियम (UI_RULES §१ + प्रयोगकर्ताको निर्णय) */
export type Tone = "holiday" | "exam" | "dept" | "event" | "weekly" | "class";

export const CELL_CLS: Record<Tone, string> = {
  holiday: "border-rose-200 bg-rose-500 text-white",
  exam: "border-amber-200 bg-amber-300 text-amber-950",
  dept: "border-violet-200 bg-violet-500 text-white",
  event: "border-indigo-200 bg-indigo-600 text-white",
  weekly: "border-rose-100 bg-rose-50 text-rose-500",
  class: "border-slate-200 bg-white text-slate-700",
};

export const LEGEND: { tone: Tone; ne: string; en: string; swatch: string }[] = [
  { tone: "event", ne: "मुख्य कार्यक्रम", en: "Campus event", swatch: "bg-indigo-600" },
  { tone: "exam", ne: "परीक्षा", en: "Exam", swatch: "bg-amber-300" },
  { tone: "dept", ne: "विभागीय कार्यक्रम", en: "Department event", swatch: "bg-violet-500" },
  { tone: "holiday", ne: "बिदा (पठनपाठन बन्द)", en: "Holiday (no teaching)", swatch: "bg-rose-500" },
  { tone: "weekly", ne: "साप्ताहिक बिदा", en: "Weekly off", swatch: "bg-rose-100" },
];

/** कार्यक्रम प्राथमिकता: बिदा > परीक्षा > विभागीय > मुख्य > साप्ताहिक > नियमित */
export function toneOf(covering: CalEvent[], weekly: boolean): Tone {
  if (covering.some((e) => e.teachingOff || e.eventType === "holiday")) return "holiday";
  if (covering.some((e) => e.eventType === "exam")) return "exam";
  if (covering.some((e) => e.eventType === "dept")) return "dept";
  if (covering.length > 0) return "event";
  if (weekly) return "weekly";
  return "class";
}

export const BS_MONTHS: { ne: string; en: string }[] = [
  { ne: "बैशाख", en: "Baisakh" }, { ne: "जेठ", en: "Jestha" }, { ne: "असार", en: "Ashad" },
  { ne: "साउन", en: "Shrawan" }, { ne: "भदौ", en: "Bhadra" }, { ne: "असोज", en: "Ashwin" },
  { ne: "कार्तिक", en: "Kartik" }, { ne: "मंसिर", en: "Mangsir" }, { ne: "पुष", en: "Poush" },
  { ne: "माघ", en: "Magh" }, { ne: "फागुन", en: "Falgun" }, { ne: "चैत", en: "Chaitra" },
];

export const WEEK: { ne: string; en: string }[] = [
  { ne: "आइत", en: "Sun" }, { ne: "सोम", en: "Mon" }, { ne: "मंगल", en: "Tue" },
  { ne: "बुध", en: "Wed" }, { ne: "बिहि", en: "Thu" }, { ne: "शुक्र", en: "Fri" }, { ne: "शनि", en: "Sat" },
];

/** ISO → "YYYY-MM-DD" (BS) */
export function ymdOf(iso: string): string {
  return adIsoToBs(iso);
}
