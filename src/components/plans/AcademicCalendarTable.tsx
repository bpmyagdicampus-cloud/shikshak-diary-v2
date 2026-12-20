import { useEffect, useState } from "react";
import { Printer, CalendarDays } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { displayDate, toNepaliDigits } from "../../lib/dates";
import type { AutoMatrixRow, MonthCol } from "../calendar/AcademicCalendarMatrix";

/** शैक्षिक क्यालेन्डरको तालिका (Annual / Unit plan भित्र): कक्षागत कार्यदिन, शिक्षण दिन, गतिविधि र प्रिन्ट */

interface Item { id: string; item_type: string; title: string; start_date: string; end_date: string; notes: string }

interface SavedMatrix {
  classLabel?: string;
  classStartDate?: string;
  totalWorkingDays?: number;
  totalTeachingDays?: number;
  monthCols?: MonthCol[];
  netTeachingOverrides?: Record<string, string>;
  rows?: AutoMatrixRow[];
}

export default function AcademicCalendarTable({ csId }: { csId: string }) {
  const { tx, lang } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const [items, setItems] = useState<Item[]>([]);
  const [matrix, setMatrix] = useState<SavedMatrix | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "none" | "ready">("idle");

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));

  useEffect(() => {
    if (!csId) return;
    let cancelled = false;
    (async () => {
      setStatus("loading");
      const cs = await supabase.from("class_subjects").select("class_id").eq("id", csId).maybeSingle();
      const classId = (cs.data as { class_id: string } | null)?.class_id;
      const cl = classId ? await supabase.from("classes").select("department_id,academic_year_id").eq("id", classId).maybeSingle() : null;
      const c = (cl?.data ?? null) as { department_id: string; academic_year_id: string } | null;
      if (!c) {
        if (!cancelled) setStatus("none");
        return;
      }

      // Check class-specific matrix saved from Department Academic Calendar
      let saved: SavedMatrix | null = null;
      try {
        const raw = localStorage.getItem(`acad_cal_matrix_class_${classId}_${c.academic_year_id}`);
        if (raw) saved = JSON.parse(raw) as SavedMatrix;
      } catch {
        saved = null;
      }
      if (!cancelled) setMatrix(saved);

      const cal = await supabase
        .from("academic_calendars")
        .select("id")
        .eq("department_id", c.department_id)
        .eq("academic_year_id", c.academic_year_id)
        .maybeSingle();
      const calId = (cal.data as { id: string } | null)?.id;
      if (calId) {
        const it = await supabase
          .from("academic_calendar_items")
          .select("id,item_type,title,start_date,end_date,notes")
          .eq("calendar_id", calId)
          .order("start_date");
        if (!cancelled) setItems(asRows<Item>(it.data));
      } else if (!cancelled) {
        setItems([]);
      }

      if (!cancelled) setStatus(saved || calId ? "ready" : "none");
    })();
    return () => { cancelled = true; };
  }, [csId]);

  if (status === "none" || status === "idle") {
    return <p className="helper">{tx("यो कक्षाको शैक्षिक कार्यतालिका अझै बनाइएको छैन।", "No academic calendar has been created for this class yet.")}</p>;
  }

  const mCols = matrix?.monthCols ?? [];
  const mRows = matrix?.rows ?? [];

  return (
    <div className="card overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2 card-title">
          <CalendarDays className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>
            {tx("कक्षागत शैक्षिक कार्यतालिका", "Class Academic Calendar")}
            {matrix?.classLabel ? ` · ${matrix.classLabel}` : ""}
          </span>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 print:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("प्रिन्ट", "Print")}
        </button>
      </div>

      {/* Summary KPI pills */}
      {matrix && (
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40">
          {matrix.classStartDate && (
            <span className="rounded-md bg-white px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
              {tx("कक्षा सुरु:", "Class Start:")} <strong className="num">{displayDate(matrix.classStartDate, datePref)}</strong>
            </span>
          )}
          <span className="rounded-md bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200">
            {tx("कुल कार्यदिन:", "Total Working Days:")} {fmtNum(matrix.totalWorkingDays ?? 0)}
          </span>
          <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200">
            {tx("खुद शिक्षण दिन:", "Net Teaching Days:")} {fmtNum(matrix.totalTeachingDays ?? 0)}
          </span>
        </div>
      )}

      {/* Compact class matrix view (if available) */}
      {mCols.length > 0 && mRows.length > 0 && (
        <div className="overflow-x-auto border-b border-slate-200 p-3 dark:border-slate-800">
          <table className="w-full min-w-[640px] border-collapse border border-slate-300 text-xs dark:border-slate-700">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800">
                <th className="border border-slate-300 px-2 py-1 text-left dark:border-slate-700">{tx("क्रियाकलाप", "Particulars")}</th>
                {mCols.map((m) => (
                  <th key={m.key} className="border border-slate-300 px-1 py-1 text-center dark:border-slate-700">
                    <div>{lang === "ne" ? m.ne : m.en}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="bg-indigo-50/40 dark:bg-indigo-950/20">
                <td className="border border-slate-300 px-2 py-1 font-semibold dark:border-slate-700">{tx("कुल कार्यदिन", "Total Working Days")}</td>
                {mCols.map((m) => (
                  <td key={m.key} className="border border-slate-300 px-1 py-1 text-center font-semibold num dark:border-slate-700">{fmtNum(m.workingDays)}</td>
                ))}
              </tr>
              <tr className="bg-emerald-50/40 dark:bg-emerald-950/20">
                <td className="border border-slate-300 px-2 py-1 font-semibold dark:border-slate-700">{tx("खुद शिक्षण दिन", "Net Teaching Days")}</td>
                {mCols.map((m) => {
                  const ov = matrix?.netTeachingOverrides?.[m.key];
                  const val = ov !== undefined && ov !== "" ? ov : String(m.workingDays);
                  return (
                    <td key={m.key} className="border border-slate-300 px-1 py-1 text-center font-semibold text-emerald-700 num dark:border-slate-700 dark:text-emerald-200">{fmtNum(val)}</td>
                  );
                })}
              </tr>
              {mRows.map((r) => (
                <tr key={r.id}>
                  <td className="border border-slate-300 px-2 py-1 dark:border-slate-700">
                    <div className="font-medium">{lang === "ne" ? (r.ne || r.en) : r.en}</div>
                  </td>
                  {r.mode === "tba" ? (
                    <td colSpan={mCols.length} className="border border-slate-300 px-2 py-1 text-center italic text-slate-600 dark:border-slate-700 dark:text-slate-300">
                      {r.tbaText || tx("सूचना पछि प्रकाशन", "To be announced")}
                    </td>
                  ) : (
                    mCols.map((m) => (
                      <td key={m.key} className="border border-slate-300 px-1 py-1 text-center num dark:border-slate-700">
                        {r.cells[m.key] ? fmtNum(r.cells[m.key]) : ""}
                      </td>
                    ))
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Database events list */}
      {items.length > 0 && (
        <table className="tbl">
          <thead><tr><th>{tx("क्रियाकलाप", "Activity")}</th><th>{tx("टिप्पणी", "Note")}</th><th>{tx("सुरु", "From")}</th><th>{tx("अन्त्य", "To")}</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="font-medium">{i.title}</td>
                <td className="helper">{i.notes || "—"}</td>
                <td className="num whitespace-nowrap">{displayDate(i.start_date, datePref)}</td>
                <td className="num whitespace-nowrap">{displayDate(i.end_date, datePref)}</td>
              </tr>
            ))}
            {status === "loading" && <tr><td colSpan={4}><div className="skeleton h-6 w-full" /></td></tr>}
          </tbody>
        </table>
      )}
    </div>
  );
}
