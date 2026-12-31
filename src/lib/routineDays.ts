/** बार अनुसार र फिक्स दुवै रुटिनका लागि साझा सहयोगी फङ्क्सनहरू (0=आइत .. 6=शनि) */

export interface WeekDayInfo {
  id: number;
  en: string;
  ne: string;
}

export const ROUTINE_WEEKDAYS: WeekDayInfo[] = [
  { id: 0, en: "Sun", ne: "आइत" },
  { id: 1, en: "Mon", ne: "सोम" },
  { id: 2, en: "Tue", ne: "मंगल" },
  { id: 3, en: "Wed", ne: "बुध" },
  { id: 4, en: "Thu", ne: "बिही" },
  { id: 5, en: "Fri", ne: "शुक्र" },
  { id: 6, en: "Sat", ne: "शनि" },
];

/** खाली वा सबै ६/७ बार भएमा null (Fixed) फर्काउँछ */
export function normalizeDays(days: number[] | null | undefined): number[] | null {
  if (!days || days.length === 0) return null;
  const uniq = Array.from(new Set(days.map(Number).filter((d) => d >= 0 && d <= 6))).sort((a, b) => a - b);
  if (uniq.length === 0 || uniq.length >= 7) return null;
  return uniq;
}

/** कुनै प्रविष्टि दिइएको बार (0..6) मा पर्छ कि पर्दैन */
export function entryMatchesDay(days: number[] | null | undefined, dayOfWeek: number): boolean {
  if (!days || days.length === 0) return true;
  return days.includes(dayOfWeek);
}

/** दुई प्रविष्टिहरूको बार जुध्छ कि जुध्दैन */
export function daysOverlap(a: number[] | null | undefined, b: number[] | null | undefined): boolean {
  const na = normalizeDays(a);
  const nb = normalizeDays(b);
  if (!na || !nb) return true;
  return na.some((d) => nb.includes(d));
}

/** प्रिन्ट र कार्डमा देखाउन छोटो बार लेबल (जस्तै "Sun–Tue" वा "आइत–मंगल") */
export function formatDaysBadge(days: number[] | null | undefined, lang: "ne" | "en"): string {
  const norm = normalizeDays(days);
  if (!norm) return "";
  const labelOf = (d: number) => {
    const info = ROUTINE_WEEKDAYS[d];
    return info ? (lang === "ne" ? info.ne : info.en) : String(d);
  };
  // लगातार बारहरू भए "Sun–Tue" ढाँचामा छोट्याउने
  const parts: string[] = [];
  let i = 0;
  while (i < norm.length) {
    let j = i;
    while (j + 1 < norm.length && norm[j + 1] === norm[j] + 1) j++;
    if (j - i >= 2) {
      parts.push(`${labelOf(norm[i])}–${labelOf(norm[j])}`);
    } else if (j === i + 1) {
      parts.push(`${labelOf(norm[i])}, ${labelOf(norm[j])}`);
    } else {
      parts.push(labelOf(norm[i]));
    }
    i = j + 1;
  }
  return parts.join(", ");
}
