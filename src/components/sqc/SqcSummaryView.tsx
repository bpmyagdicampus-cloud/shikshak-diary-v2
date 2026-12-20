import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useT } from "../../lib/i18n";
import { formatDuration, isClassHeldStatus, minutesDiff } from "../../lib/sqcHelpers";
import type { SqcClassOption, SqcLogRow, TeacherStatus } from "../../hooks/useSqc";

interface Props {
  logs: SqcLogRow[];
  options: SqcClassOption[];
}

interface AggRow {
  key: string;
  total: number;
  held: number;
  notHeld: number;
  late: number;
  durSum: number;
  durCount: number;
}

function buildGroup(
  logs: SqcLogRow[],
  getKey: (l: SqcLogRow) => string,
): AggRow[] {
  const m = new Map<string, AggRow>();
  for (const l of logs) {
    const key = getKey(l) || "—";
    const row = m.get(key) ?? { key, total: 0, held: 0, notHeld: 0, late: 0, durSum: 0, durCount: 0 };
    row.total += 1;
    if (isClassHeldStatus(l.teacherStatus)) row.held += 1;
    else row.notHeld += 1;
    const lateMins = minutesDiff(l.scheduledStart, l.actualArrival);
    if (lateMins !== null && lateMins > 2) row.late += 1;
    const dur = minutesDiff(l.actualArrival, l.actualDeparture);
    if (dur !== null && dur >= 0) {
      row.durSum += dur;
      row.durCount += 1;
    }
    m.set(key, row);
  }
  return Array.from(m.values()).sort((a, b) => b.total - a.total);
}

export default function SqcSummaryView({ logs, options }: Props) {
  const { tx } = useT();
  const [month, setMonth] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");

  const optMap = useMemo(() => {
    const m = new Map<string, SqcClassOption>();
    options.forEach((o) => m.set(`${o.classSubjectId}|${o.sectionId}`, o));
    return m;
  }, [options]);

  const classes = useMemo(() => Array.from(new Set(options.map((o) => o.className))).sort(), [options]);
  const teachers = useMemo(() => Array.from(new Set(options.map((o) => o.teacherName).filter(Boolean))).sort(), [options]);
  const subjects = useMemo(() => Array.from(new Set(options.map((o) => o.subjectName))).sort(), [options]);

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      if (month && !l.logDate.startsWith(month)) return false;
      const opt = optMap.get(`${l.classSubjectId}|${l.sectionId}`);
      if (classFilter && opt?.className !== classFilter) return false;
      if (teacherFilter && opt?.teacherName !== teacherFilter) return false;
      if (subjectFilter && opt?.subjectName !== subjectFilter) return false;
      return true;
    });
  }, [logs, month, classFilter, teacherFilter, subjectFilter, optMap]);

  const statusText = (s: TeacherStatus) =>
    ({
      taught: tx("पढाइ भयो", "Taught"),
      not_taught: tx("पढाइ भएन", "Not taught"),
      substitute: tx("वैकल्पिक शिक्षक", "Substitute"),
      holiday: tx("बिदा", "Holiday"),
      cancelled: tx("रद्द", "Cancelled"),
    })[s];

  const byStatus = useMemo(() => buildGroup(filtered, (l) => statusText(l.teacherStatus)), [filtered]);
  const byClass = useMemo(
    () => buildGroup(filtered, (l) => optMap.get(`${l.classSubjectId}|${l.sectionId}`)?.className ?? "—"),
    [filtered, optMap],
  );
  const byTeacher = useMemo(
    () => buildGroup(filtered, (l) => optMap.get(`${l.classSubjectId}|${l.sectionId}`)?.teacherName || tx("तोकिएको छैन", "Unassigned")),
    [filtered, optMap],
  );
  const bySubject = useMemo(
    () => buildGroup(filtered, (l) => optMap.get(`${l.classSubjectId}|${l.sectionId}`)?.subjectName ?? "—"),
    [filtered, optMap],
  );

  const renderTable = (title: string, colLabel: string, rows: AggRow[]) => (
    <div className="card space-y-2 overflow-x-auto">
      <h3 className="text-sm font-semibold">{title}</h3>
      {!rows.length ? (
        <p className="text-xs text-slate-500">{tx("डाटा छैन।", "No data.")}</p>
      ) : (
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
              <th className="py-1.5 pr-3">{colLabel}</th>
              <th className="py-1.5 pr-2 text-right">{tx("कुल", "Total")}</th>
              <th className="py-1.5 pr-2 text-right">{tx("पढाइ भयो", "Held")}</th>
              <th className="py-1.5 pr-2 text-right">{tx("भएन", "Not held")}</th>
              <th className="py-1.5 pr-2 text-right">{tx("ढिलो", "Late")}</th>
              <th className="py-1.5 pr-2 text-right">{tx("औसत समय", "Avg. time")}</th>
              <th className="py-1.5 text-right">{tx("दर %", "Held %")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const pct = r.total ? Math.round((r.held / r.total) * 100) : 0;
              return (
                <tr key={r.key} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 pr-3 font-medium">{r.key}</td>
                  <td className="py-1.5 pr-2 text-right">{r.total}</td>
                  <td className="py-1.5 pr-2 text-right text-emerald-700">{r.held}</td>
                  <td className="py-1.5 pr-2 text-right text-rose-700">{r.notHeld}</td>
                  <td className="py-1.5 pr-2 text-right text-amber-700">{r.late}</td>
                  <td className="py-1.5 pr-2 text-right">{r.durCount ? formatDuration(Math.round(r.durSum / r.durCount)) : "—"}</td>
                  <td className="py-1.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <span className="block h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </span>
                      <span>{`${pct}%`}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-2">
        <input type="month" className="field w-40 py-1.5 text-xs" value={month} onChange={(e) => setMonth(e.target.value)} />
        <select className="field w-40 py-1.5 text-xs" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
          <option value="">{tx("सबै कक्षा", "All classes")}</option>
          {classes.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="field w-40 py-1.5 text-xs" value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
          <option value="">{tx("सबै शिक्षक", "All teachers")}</option>
          {teachers.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="field w-40 py-1.5 text-xs" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
          <option value="">{tx("सबै विषय", "All subjects")}</option>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button
          type="button"
          className="btn-ghost text-xs"
          onClick={() => { setMonth(""); setClassFilter(""); setTeacherFilter(""); setSubjectFilter(""); }}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रिसेट", "Reset")}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {renderTable(tx("स्थिति अनुसार सारांश", "Status breakdown"), tx("स्थिति", "Status"), byStatus)}
        {renderTable(tx("कक्षा अनुसार सारांश", "By class"), tx("कक्षा", "Class"), byClass)}
        {renderTable(tx("शिक्षक अनुसार सारांश", "By teacher"), tx("शिक्षक", "Teacher"), byTeacher)}
        {renderTable(tx("विषय अनुसार सारांश", "By subject"), tx("विषय", "Subject"), bySubject)}
      </div>
    </div>
  );
}
