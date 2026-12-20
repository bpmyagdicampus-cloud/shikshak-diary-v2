import { addDays, weekdayOf } from "./calendarDays";
import type { CalItem } from "../hooks/useAcademicCalendar";

/**
 * विभागीय शैक्षिक कार्यतालिका + क्याम्पस बिदा + साप्ताहिक बिदा (शनिबार) कटाएर
 * Lecture Hours (LH) बाट शिक्षण दिन गणना गरी सुरु/अन्त्य मिति स्वतः निर्धारण गर्ने।
 */

const NON_TEACHING_TYPES = new Set([
  "holiday",
  "vacation",
  "exam",
  "break",
  "festival",
  "winter_vacation",
  "summer_vacation",
  "terminal_exam",
  "pre_board",
  "board_exam",
  "internal_exam",
]);

function isNonTeachingItem(item: CalItem): boolean {
  const t = (item.item_type || "").toLowerCase();
  if (NON_TEACHING_TYPES.has(t)) return true;
  if (/holiday|vacation|exam|break|off|leave/i.test(t)) return true;
  const title = `${item.title || ""} ${item.title_en || ""}`;
  if (/holiday|vacation|exam|break|closed|\u092c\u093f\u0926\u093e|\u092a\u0930\u0940\u0915\u094d\u0937\u093e|\u092c\u0928\u094d\u0926/i.test(title)) return true;
  return false;
}

/** बिदा वा पढाइ नहुने सबै AD ISO मितिहरूको सेट बनाउने */
export function buildOffDateSet(
  deptItems: CalItem[],
  campusNonTeaching: { startDate: string; endDate?: string | null }[] = []
): Set<string> {
  const off = new Set<string>();

  const addRange = (start: string | null | undefined, end: string | null | undefined) => {
    if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return;
    const stop = end && /^\d{4}-\d{2}-\d{2}$/.test(end) && end >= start ? end : start;
    let cur = start;
    let guard = 0;
    while (cur <= stop && guard < 400) {
      off.add(cur);
      cur = addDays(cur, 1);
      guard++;
    }
  };

  deptItems.forEach((item) => {
    if (item.is_tba) return;
    if (isNonTeachingItem(item)) {
      addRange(item.start_date, item.end_date);
    }
  });

  campusNonTeaching.forEach((ev) => {
    addRange(ev.startDate, ev.endDate ?? ev.startDate);
  });

  return off;
}

/** दिइएको मिति वा त्यसपछिको पहिलो पढाइ हुने दिन */
export function nextTeachingDay(fromIso: string, offDates: Set<string>, weeklyOff: number[] = [6]): string {
  if (!fromIso || !/^\d{4}-\d{2}-\d{2}$/.test(fromIso)) return fromIso;
  let cur = fromIso;
  for (let i = 0; i < 400; i++) {
    if (!weeklyOff.includes(weekdayOf(cur)) && !offDates.has(cur)) {
      return cur;
    }
    cur = addDays(cur, 1);
  }
  return fromIso;
}

export interface AutoDateResult {
  startDate: string;
  endDate: string;
  teachingDays: number;
  skippedDays: number;
}

/** LH संख्या र सुरु मितिबाट बिदा/शनिबार कटाएर अन्त्य मिति गणना */
export function calculateUnitDateRange(
  startIso: string,
  lh: number,
  offDates: Set<string>,
  weeklyOff: number[] = [6]
): AutoDateResult {
  const needed = Math.max(1, Math.ceil(Number.isFinite(lh) && lh > 0 ? lh : 1));
  const actualStart = nextTeachingDay(startIso, offDates, weeklyOff);
  let cur = actualStart;
  let counted = 1;
  let skipped = 0;

  for (let guard = 0; counted < needed && guard < 600; guard++) {
    cur = addDays(cur, 1);
    if (weeklyOff.includes(weekdayOf(cur)) || offDates.has(cur)) {
      skipped++;
    } else {
      counted++;
    }
  }

  return {
    startDate: actualStart,
    endDate: cur,
    teachingDays: counted,
    skippedDays: skipped,
  };
}

/** धेरै एकाइहरूलाई क्रमशः शैक्षिक कार्यतालिकाअनुसार मिति भर्ने */
export function scheduleUnitsSequentially<T extends { plannedLh: number }>(
  units: T[],
  anchorStartIso: string,
  offDates: Set<string>,
  weeklyOff: number[] = [6]
): Array<T & { startDate: string; endDate: string }> {
  let cursor = nextTeachingDay(anchorStartIso, offDates, weeklyOff);
  return units.map((u) => {
    const res = calculateUnitDateRange(cursor, u.plannedLh, offDates, weeklyOff);
    cursor = nextTeachingDay(addDays(res.endDate, 1), offDates, weeklyOff);
    return {
      ...u,
      startDate: res.startDate,
      endDate: res.endDate,
    };
  });
}
