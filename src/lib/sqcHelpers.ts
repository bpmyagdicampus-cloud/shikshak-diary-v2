export function parseTimeToMinutes(t: string | null | undefined): number | null {
  if (!t) return null;
  const clean = t.trim();
  const m = /^(\d{1,2}):(\d{2})/.exec(clean);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (Number.isNaN(hh) || Number.isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function minutesDiff(start: string | null | undefined, end: string | null | undefined): number | null {
  const s = parseTimeToMinutes(start);
  const e = parseTimeToMinutes(end);
  if (s === null || e === null) return null;
  return e - s;
}

export function formatDuration(mins: number | null | undefined): string {
  if (mins === null || mins === undefined || Number.isNaN(mins) || mins < 0) return "—";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function computeAutoRemark(
  scheduledStart: string | null,
  scheduledEnd: string | null,
  actualArrival: string | null,
  actualDeparture: string | null,
  tx: (ne: string, en: string) => string,
): string[] {
  const notes: string[] = [];
  const lateMins = minutesDiff(scheduledStart, actualArrival);
  if (lateMins !== null && lateMins > 2) {
    notes.push(`${tx("ढिलो", "Late")} ${lateMins} min`);
  }
  const leftEarlyMins = minutesDiff(actualDeparture, scheduledEnd);
  if (leftEarlyMins !== null && leftEarlyMins > 2) {
    notes.push(`${tx("चाँडो प्रस्थान", "Left early")} ${leftEarlyMins} min`);
  }
  const overstayMins = minutesDiff(scheduledEnd, actualDeparture);
  if (overstayMins !== null && overstayMins > 5) {
    notes.push(`${tx("कक्षा सकिएपछि बसाइ", "Stayed after class end")} ${overstayMins} min`);
  }
  return notes;
}

export function isClassHeldStatus(status: string): boolean {
  return status === "taught" || status === "substitute";
}
