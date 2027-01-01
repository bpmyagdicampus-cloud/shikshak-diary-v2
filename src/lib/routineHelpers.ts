import { daysOverlap } from "./routineDays";
export interface TimeSpan {
  startMin: number;
  endMin: number;
  start24: string;
  end24: string;
}

function to24Parts(hh: number, mm: number, ampm?: string): { h: number; m: number } {
  let h = hh;
  const ap = (ampm ?? "").toUpperCase();
  if (ap === "PM" && h < 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return { h, m: mm };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function format24To12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!m) return hhmm;
  const h24 = Number(m[1]);
  const mm = Number(m[2]);
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${pad2(mm)}${suffix}`;
}

export function formatRangeDisplay(start24: string, end24: string): string {
  if (!start24 || !end24) return "";
  const s = format24To12(start24);
  const e = format24To12(end24);
  // Compact format like "5:45-6:30AM" when both share AM/PM
  const sAp = s.slice(-2);
  const eAp = e.slice(-2);
  if (sAp === eAp) {
    return `${s.slice(0, -2)}-${e}`;
  }
  return `${s}-${e}`;
}

export function parseSlotSpan(startTime?: string | null, endTime?: string | null, timeRange?: string | null): TimeSpan | null {
  if (startTime && endTime) {
    const sm = /^(\d{1,2}):(\d{2})/.exec(startTime.trim());
    const em = /^(\d{1,2}):(\d{2})/.exec(endTime.trim());
    if (sm && em) {
      const sH = Number(sm[1]);
      const sM = Number(sm[2]);
      const eH = Number(em[1]);
      const eM = Number(em[2]);
      const startMin = sH * 60 + sM;
      const endMin = eH * 60 + eM;
      if (endMin > startMin) {
        return {
          startMin,
          endMin,
          start24: `${pad2(sH)}:${pad2(sM)}`,
          end24: `${pad2(eH)}:${pad2(eM)}`,
        };
      }
    }
  }
  if (!timeRange) return null;
  const clean = timeRange.replace(/\s+/g, "").replace(/[–—]/g, "-");
  const m = /^(\d{1,2}):(\d{2})(AM|PM|am|pm)?-(\d{1,2}):(\d{2})(AM|PM|am|pm)?$/.exec(clean);
  if (!m) return null;
  const sAp = m[3] || m[6];
  const eAp = m[6] || m[3];
  const s = to24Parts(Number(m[1]), Number(m[2]), sAp);
  const e = to24Parts(Number(m[4]), Number(m[5]), eAp);
  const startMin = s.h * 60 + s.m;
  const endMin = e.h * 60 + e.m;
  if (endMin <= startMin) return null;
  return {
    startMin,
    endMin,
    start24: `${pad2(s.h)}:${pad2(s.m)}`,
    end24: `${pad2(e.h)}:${pad2(e.m)}`,
  };
}

export function spansOverlap(a: TimeSpan | null, b: TimeSpan | null): boolean {
  if (!a || !b) return false;
  return a.startMin < b.endMin && b.startMin < a.endMin;
}

export function makeTeacherInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
}

export interface OrgClashItem {
  kind: "teacher" | "room";
  routineTitle: string;
  programName: string;
  yearLabel: string;
  groupLabel: string;
  subjectName: string;
  roomNo: string;
  teacherName: string;
  timeRange: string;
  sameRoutine: boolean;
}

export interface OrgClashCandidate {
  entryId?: string;
  routineId: string;
  rowId: string;
  slotId: string;
  daysOfWeek?: number[] | null;
  teacherUserId: string | null;
  teacherName: string;
  roomNo: string;
  subjectName: string;
  timeRange: string;
  span: TimeSpan | null;
  routineTitle: string;
  programName: string;
  yearLabel: string;
  groupLabel: string;
}

export function detectOrgClashes(
  target: {
    entryId?: string | null;
    routineId: string;
    rowId: string;
    slotId: string;
    daysOfWeek?: number[] | null;
    span: TimeSpan | null;
    teacherUserId: string | null;
    teacherName: string;
    roomNo: string;
  },
  allEntries: OrgClashCandidate[],
): OrgClashItem[] {
  if (!target.span) return [];
  const normTeacher = target.teacherName.trim().toLowerCase();
  const normRoom = target.roomNo.trim().toLowerCase();
  const clashes: OrgClashItem[] = [];

  for (const other of allEntries) {
    // Skip the exact same entry being edited
    if (target.entryId && other.entryId && target.entryId === other.entryId) continue;
    // Skip editing the same fixed cell when no entryId is given
    if (!target.entryId && other.rowId === target.rowId && other.slotId === target.slotId && (!target.daysOfWeek || target.daysOfWeek.length === 0)) continue;
    // Day-aware check: different weekdays (e.g. Mon-Tue vs Wed-Fri) never clash
    if (!daysOverlap(target.daysOfWeek, other.daysOfWeek)) continue;
    if (!spansOverlap(target.span, other.span)) continue;

    // 1. Teacher clash (by teacher_user_id first, fallback to exact non-empty name)
    const sameTeacherById = Boolean(target.teacherUserId && other.teacherUserId && target.teacherUserId === other.teacherUserId);
    const sameTeacherByName = Boolean(
      !target.teacherUserId && !other.teacherUserId && normTeacher && normTeacher === other.teacherName.trim().toLowerCase(),
    );
    const crossNameMatch = Boolean(
      (target.teacherUserId || other.teacherUserId) && normTeacher && normTeacher === other.teacherName.trim().toLowerCase(),
    );

    if (sameTeacherById || sameTeacherByName || crossNameMatch) {
      clashes.push({
        kind: "teacher",
        routineTitle: other.routineTitle,
        programName: other.programName,
        yearLabel: other.yearLabel,
        groupLabel: other.groupLabel,
        subjectName: other.subjectName,
        roomNo: other.roomNo,
        teacherName: other.teacherName,
        timeRange: other.timeRange,
        sameRoutine: other.routineId === target.routineId,
      });
    }

    // 2. Room clash (same non-empty room number at overlapping time)
    if (normRoom && normRoom === other.roomNo.trim().toLowerCase()) {
      clashes.push({
        kind: "room",
        routineTitle: other.routineTitle,
        programName: other.programName,
        yearLabel: other.yearLabel,
        groupLabel: other.groupLabel,
        subjectName: other.subjectName,
        roomNo: other.roomNo,
        teacherName: other.teacherName,
        timeRange: other.timeRange,
        sameRoutine: other.routineId === target.routineId,
      });
    }
  }
  return clashes;
}

export interface GeneratedSlot {
  label: string;
  start: string;
  end: string;
  timeRange: string;
  isBreak: boolean;
}

export interface TimeTemplateConfig {
  start_time: string;
  period_minutes: number;
  total_periods: number;
  break_after_period: number; // 0 = no break, 2 = after P2, 3 = after P3, etc.
  break_minutes: number;
}

function minsTo24(totalMins: number): string {
  const clamped = ((totalMins % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

/** Auto-calculates all period & break slots from Start Time, Duration, Count, and Break After Period. */
export function generateSlotsFromTemplate(cfg: TimeTemplateConfig): GeneratedSlot[] {
  const m = /^(\d{1,2}):(\d{2})/.exec((cfg.start_time || "").trim());
  if (!m) return [];
  let cursor = Number(m[1]) * 60 + Number(m[2]);
  const dur = Math.max(15, Math.min(180, Number(cfg.period_minutes) || 45));
  const count = Math.max(1, Math.min(10, Number(cfg.total_periods) || 5));
  const breakAfter = Math.max(0, Math.min(count - 1, Number(cfg.break_after_period) || 0));
  const breakDur = Math.max(0, Math.min(120, Number(cfg.break_minutes) || 0));

  const out: GeneratedSlot[] = [];
  for (let i = 1; i <= count; i++) {
    const start = minsTo24(cursor);
    cursor += dur;
    const end = minsTo24(cursor);
    out.push({
      label: `P${i}`,
      start,
      end,
      timeRange: formatRangeDisplay(start, end),
      isBreak: false,
    });
    if (breakAfter > 0 && i === breakAfter && breakDur > 0) {
      const bStart = minsTo24(cursor);
      cursor += breakDur;
      const bEnd = minsTo24(cursor);
      out.push({
        label: "Break",
        start: bStart,
        end: bEnd,
        timeRange: formatRangeDisplay(bStart, bEnd),
        isBreak: true,
      });
    }
  }
  return out;
}
