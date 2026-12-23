import { useEffect, useMemo, useState } from "react";
import { Printer, Pencil, Check, CalendarRange } from "lucide-react";
import { useT } from "../../lib/i18n";
import { adIsoToBs, toNepaliDigits } from "../../lib/dates";
import BsDateInput from "../common/BsDateInput";
import { ReportLetterhead, useReportOrg } from "../reports/ReportLetterhead";

export interface MatrixCalendarItem {
  id: string;
  itemType: string;
  title: string;
  titleEn?: string | null;
  classId?: string | null;
  startDate: string | null;
  endDate: string | null;
  isTba?: boolean;
  tbaText?: string | null;
  notes: string;
  source?: "campus" | "dept";
}

export interface HolidayRange {
  start: string;
  end: string;
  title?: string;
}

interface BsMonthInfo {
  num: number;
  ne: string;
  en: string;
}

export const BS_MONTHS_INFO: BsMonthInfo[] = [
  { num: 1, ne: "बैशाख", en: "Baishakh" },
  { num: 2, ne: "जेठ", en: "Jestha" },
  { num: 3, ne: "असार", en: "Asad" },
  { num: 4, ne: "साउन", en: "Shrawan" },
  { num: 5, ne: "भदौ", en: "Bhadra" },
  { num: 6, ne: "असोज", en: "Ashwin" },
  { num: 7, ne: "कार्तिक", en: "Kartik" },
  { num: 8, ne: "मंसिर", en: "Mangshir" },
  { num: 9, ne: "पुस", en: "Poush" },
  { num: 10, ne: "माघ", en: "Magh" },
  { num: 11, ne: "फागुन", en: "Falgun" },
  { num: 12, ne: "चैत", en: "Chaitra" },
];

export interface MonthCol {
  key: string; // e.g. "2083-05"
  bsYear: number;
  bsMonth: number;
  en: string;
  ne: string;
  totalDays: number;
  workingDays: number;
}

export interface AutoMatrixRow {
  id: string;
  en: string;
  ne: string;
  mode: "grid" | "tba";
  cells: Record<string, string>;
  tbaText: string;
  source?: "campus" | "dept";
}

function addDaysIso(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function dayOfWeekIso(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function isHoliday(iso: string, ranges: HolidayRange[]): boolean {
  for (const r of ranges) {
    if (iso >= r.start && iso <= (r.end || r.start)) return true;
  }
  return false;
}

/** Computes BS month columns and working days within [startIso, endIso] excluding weekly off & annual calendar holidays */
export function computeMonthCols(
  startIso: string,
  endIso: string,
  weeklyOffDays: number[],
  holidayRanges: HolidayRange[]
): MonthCol[] {
  if (!startIso || !endIso || endIso < startIso) return [];
  const offSet = new Set(weeklyOffDays.length > 0 ? weeklyOffDays : [6]);
  const map = new Map<string, MonthCol>();
  const order: string[] = [];

  let cur = startIso;
  for (let i = 0; i < 400; i++) {
    const [by, bm] = adIsoToBs(cur).split("-").map(Number);
    const key = `${by}-${String(bm).padStart(2, "0")}`;
    let col = map.get(key);
    if (!col) {
      const info = BS_MONTHS_INFO.find((x) => x.num === bm) ?? { num: bm, en: `M${bm}`, ne: `${bm}` };
      col = { key, bsYear: by, bsMonth: bm, en: info.en, ne: info.ne, totalDays: 0, workingDays: 0 };
      map.set(key, col);
      order.push(key);
    }
    col.totalDays += 1;
    const dow = dayOfWeekIso(cur);
    if (!offSet.has(dow) && !isHoliday(cur, holidayRanges)) {
      col.workingDays += 1;
    }
    if (cur >= endIso) break;
    cur = addDaysIso(cur, 1);
  }
  return order.map((k) => map.get(k)!);
}

/** Converts fixed-date and TBA records into ordered BS month matrix rows */
function buildAutoRows(items: MatrixCalendarItem[], monthCols: MonthCol[], classStartDate: string): AutoMatrixRow[] {
  const validKeys = new Set(monthCols.map((m) => m.key));
  const fixedRows: AutoMatrixRow[] = [];
  const tbaRows: AutoMatrixRow[] = [];

  // Auto-include Class Start Date row if chosen and not already entered as class_start item
  const hasClassStart = items.some((it) => it.itemType === "class_start" && !it.isTba);
  if (classStartDate && !hasClassStart) {
    const [sy, sm, sd] = adIsoToBs(classStartDate).split("-").map(Number);
    const key = `${sy}-${String(sm).padStart(2, "0")}`;
    if (validKeys.has(key)) {
      fixedRows.push({
        id: "auto_class_start",
        en: "Classes Start",
        ne: "कक्षा आरम्भ",
        mode: "grid",
        cells: { [key]: String(sd) },
        tbaText: "",
        source: "dept",
      });
    }
  }

  // Sort fixed items chronologically, then TBA items
  const sorted = [...items].sort((a, b) => {
    if (Boolean(a.isTba) !== Boolean(b.isTba)) return a.isTba ? 1 : -1;
    return (a.startDate ?? "9999-12-31").localeCompare(b.startDate ?? "9999-12-31");
  });

  for (const it of sorted) {
    const ne = it.title;
    const en = it.titleEn || it.title;
    if (it.isTba || !it.startDate) {
      tbaRows.push({
        id: it.id,
        en,
        ne,
        mode: "tba",
        cells: {},
        tbaText: it.tbaText || it.notes || "",
        source: it.source,
      });
      continue;
    }

    // Spread multi-day range cleanly across each BS month column it overlaps
    const cells: Record<string, string> = {};
    const end = it.endDate && it.endDate >= it.startDate ? it.endDate : it.startDate;
    const monthBuckets = new Map<string, { min: number; max: number }>();

    let cur = it.startDate;
    for (let i = 0; i < 400; i++) {
      const [by, bm, bd] = adIsoToBs(cur).split("-").map(Number);
      const key = `${by}-${String(bm).padStart(2, "0")}`;
      if (validKeys.has(key)) {
        const b = monthBuckets.get(key);
        if (!b) monthBuckets.set(key, { min: bd, max: bd });
        else {
          if (bd < b.min) b.min = bd;
          if (bd > b.max) b.max = bd;
        }
      }
      if (cur >= end) break;
      cur = addDaysIso(cur, 1);
    }

    monthBuckets.forEach((b, key) => {
      cells[key] = b.min === b.max ? `${b.min}` : `${b.min}-${b.max}`;
    });

    if (Object.keys(cells).length > 0) {
      fixedRows.push({
        id: it.id,
        en,
        ne,
        mode: "grid",
        cells,
        tbaText: "",
        source: it.source,
      });
    }
  }

  return [...fixedRows, ...tbaRows];
}

interface ReportPrefs {
  startDate: string;
  endDate: string;
  classStartDate: string;
  university: string;
  campusName: string;
  preparedBy: string;
  approvedBy: string;
  netTeachingOverrides: Record<string, string>;
}

interface Props {
  storageKey: string;
  classMirrorKey?: string | null;
  campusName: string;
  deptName: string;
  className: string;
  yearName: string;
  defaultStartDate: string;
  defaultEndDate: string;
  weeklyOffDays: number[];
  holidayRanges: HolidayRange[];
  items: MatrixCalendarItem[];
  canEdit: boolean;
}

export default function AcademicCalendarMatrix({
  storageKey,
  classMirrorKey,
  campusName,
  deptName,
  className,
  yearName,
  defaultStartDate,
  defaultEndDate,
  weeklyOffDays,
  holidayRanges,
  items,
  canEdit,
}: Props) {
  const { tx, pick, lang } = useT();
  const reportOrg = useReportOrg();
  const [editingMeta, setEditingMeta] = useState(false);

  const loadPrefs = (): ReportPrefs => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const p = JSON.parse(raw) as Partial<ReportPrefs>;
        return {
          startDate: p.startDate ?? defaultStartDate,
          endDate: p.endDate ?? defaultEndDate,
          classStartDate: p.classStartDate ?? defaultStartDate,
          university: p.university ?? "TRIBHUVAN UNIVERSITY",
          campusName: p.campusName ?? (campusName || "CAMPUS NAME"),
          preparedBy: p.preparedBy ?? "",
          approvedBy: p.approvedBy ?? "",
          netTeachingOverrides: p.netTeachingOverrides ?? {},
        };
      }
    } catch {
      // ignore corrupted storage
    }
    return {
      startDate: defaultStartDate,
      endDate: defaultEndDate,
      classStartDate: defaultStartDate,
      university: "TRIBHUVAN UNIVERSITY",
      campusName: campusName || "CAMPUS NAME",
      preparedBy: "",
      approvedBy: "",
      netTeachingOverrides: {},
    };
  };

  const [prefs, setPrefs] = useState<ReportPrefs>(loadPrefs);

  useEffect(() => {
    setPrefs(loadPrefs());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const monthCols = useMemo(
    () => computeMonthCols(prefs.startDate, prefs.endDate, weeklyOffDays, holidayRanges),
    [prefs.startDate, prefs.endDate, weeklyOffDays, holidayRanges]
  );

  const rows = useMemo(
    () => buildAutoRows(items, monthCols, prefs.classStartDate),
    [items, monthCols, prefs.classStartDate]
  );

  const totalWorking = monthCols.reduce((s, c) => s + c.workingDays, 0);
  const netTeachingValue = (col: MonthCol) => {
    const ov = prefs.netTeachingOverrides[col.key];
    return ov !== undefined && ov !== "" ? ov : String(col.workingDays);
  };
  const totalTeaching = monthCols.reduce((s, c) => {
    const n = Number(netTeachingValue(c));
    return s + (Number.isFinite(n) ? n : c.workingDays);
  }, 0);

  // Save preferences + computed snapshot for Annual Unit Plan view/print
  useEffect(() => {
    try {
      const payload = JSON.stringify({
        ...prefs,
        classLabel: className || deptName,
        monthCols,
        totalWorkingDays: totalWorking,
        totalTeachingDays: totalTeaching,
        rows,
      });
      localStorage.setItem(storageKey, payload);
      if (classMirrorKey) localStorage.setItem(classMirrorKey, payload);
    } catch {
      // ignore quota errors
    }
  }, [storageKey, classMirrorKey, prefs, className, deptName, monthCols, totalWorking, totalTeaching, rows]);

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));

  return (
    <div className="space-y-4">
      {/* Controls bar (hidden on print) */}
      <div className="card space-y-4 print:hidden">
        <div className="grid gap-3 sm:grid-cols-3">
          <BsDateInput
            label={tx("क्यालेन्डर सुरु मिति *", "Calendar Start Date *")}
            value={prefs.startDate}
            onChange={(iso) => setPrefs((p) => ({ ...p, startDate: iso }))}
          />
          <BsDateInput
            label={tx("क्यालेन्डर अन्त्य मिति *", "Calendar End Date *")}
            value={prefs.endDate}
            onChange={(iso) => setPrefs((p) => ({ ...p, endDate: iso }))}
          />
          <BsDateInput
            label={tx("कक्षा सुरु हुने मिति *", "Class Start Date *")}
            value={prefs.classStartDate}
            onChange={(iso) => setPrefs((p) => ({ ...p, classStartDate: iso }))}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-200">
              <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
              {fmtNum(monthCols.length)} {tx("महिना", "months")}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {tx("कुल कार्यदिन:", "Total Working Days:")} {fmtNum(totalWorking)}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-200">
              {tx("खुद शिक्षण दिन:", "Net Teaching Days:")} {fmtNum(totalTeaching)}
            </span>
            <span className="text-[11px] text-slate-500">
              {tx("(फाराम र वार्षिक पात्रोबाट स्वतः तयार)", "(Auto-generated from form & annual calendar)")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => window.print()} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-800 px-3.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900">
              <Printer className="h-4 w-4" aria-hidden="true" />
              {tx("एक पाना प्रिन्ट / PDF", "Print 1-Page / PDF")}
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => setEditingMeta((v) => !v)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm font-semibold transition ${
                  editingMeta ? "bg-emerald-600 text-white hover:bg-emerald-700" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                {editingMeta ? <Check className="h-4 w-4" aria-hidden="true" /> : <Pencil className="h-4 w-4" aria-hidden="true" />}
                {editingMeta ? tx("सकियो", "Done") : tx("शिक्षण दिन / हेडर मिलाउनुहोस्", "Adjust teaching days / header")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Single-page Printable Official Report Sheet */}
      <div className="print-sheet report-sheet rounded-xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white p-5 shadow-sm print:rounded-none print:border-0 print:p-2 print:shadow-none print:break-inside-avoid dark:border-slate-800 dark:bg-slate-900">
        {editingMeta ? (
          <div className="mx-auto mb-3 max-w-md space-y-1.5 print:hidden">
            <input className="field h-8 text-center text-xs uppercase tracking-wider" value={prefs.university} onChange={(e) => setPrefs((p) => ({ ...p, university: e.target.value }))} placeholder="University" />
            <input className="field h-9 text-center text-lg font-bold uppercase" value={prefs.campusName} onChange={(e) => setPrefs((p) => ({ ...p, campusName: e.target.value }))} placeholder="Campus Name" />
          </div>
        ) : (
          <ReportLetterhead
            campusName={reportOrg ? pick(reportOrg.name, reportOrg.name_en) : (prefs.campusName || campusName)}
            campusAddress={reportOrg ? pick(reportOrg.address ?? "", reportOrg.address_en) : ""}
            campusPhone={reportOrg?.phone ?? undefined}
            campusEmail={reportOrg?.email ?? undefined}
            campusWebsite={reportOrg?.website ?? undefined}
            campusLogo={reportOrg?.logo_url ?? undefined}
            title={tx("शैक्षिक कार्यतालिका", "Academic Calendar")}
            metaLine={[deptName, className && className !== deptName ? className : "", yearName ? `${tx("शैक्षिक सत्र", "Academic Year")}: ${yearName}` : ""].filter(Boolean).join(" · ")}
          />
        )}

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800 print:text-[10px] dark:text-slate-200">
          <span>{className || deptName}</span>
          <span className="num">
            {tx("शैक्षिक सत्र:", "Academic Year:")} {yearName}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse border border-slate-400 text-xs print:min-w-0 print:text-[9.5px] dark:border-slate-600">
            <thead>
              <tr className="bg-slate-50 text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                <th className="w-[240px] border border-slate-400 px-2 py-1.5 text-left align-middle print:w-[190px] dark:border-slate-600">
                  <div className="font-bold">Particulars \ Months</div>
                  <div className="text-[10px] font-normal text-slate-600 print:text-[8.5px] dark:text-slate-400">{tx("विवरण \\ महिना", "Activity \\ Month")}</div>
                </th>
                {monthCols.map((m) => (
                  <th key={m.key} className="min-w-[46px] border border-slate-400 px-1 py-1 text-center align-middle dark:border-slate-600">
                    <div className="font-bold leading-tight">{m.en}</div>
                    <div className="text-[10px] font-normal text-slate-600 print:text-[8.5px] dark:text-slate-400">{m.ne}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* Total Working Days (Auto from Annual Calendar holidays) */}
              <tr className="bg-indigo-50/40 dark:bg-indigo-950/20">
                <td className="border border-slate-400 px-2 py-1.5 dark:border-slate-600">
                  <div className="font-bold leading-snug text-slate-900 dark:text-slate-100">Total Working Days</div>
                  <div className="text-[10px] text-slate-600 print:text-[8.5px] dark:text-slate-400">{tx("कुल कार्यदिन (बिदा कटाएर)", "Auto from annual calendar")}</div>
                </td>
                {monthCols.map((m) => (
                  <td key={m.key} className="border border-slate-400 px-1 py-1 text-center font-bold text-slate-900 num dark:border-slate-600 dark:text-slate-100">
                    {fmtNum(m.workingDays)}
                  </td>
                ))}
              </tr>

              {/* Net Teaching Days (Defaults to Total Working Days, manually editable) */}
              <tr className="bg-emerald-50/40 dark:bg-emerald-950/20">
                <td className="border border-slate-400 px-2 py-1.5 dark:border-slate-600">
                  <div className="font-bold leading-snug text-slate-900 dark:text-slate-100">Net Teaching Days</div>
                  <div className="text-[10px] text-slate-600 print:text-[8.5px] dark:text-slate-400">{tx("खुद शिक्षण दिन", "Editable")}</div>
                </td>
                {monthCols.map((m) => (
                  <td key={m.key} className="border border-slate-400 px-1 py-1 text-center font-bold text-emerald-800 num dark:border-slate-600 dark:text-emerald-200">
                    {editingMeta ? (
                      <input
                        className="w-full rounded border border-emerald-300 bg-white px-0.5 py-0.5 text-center text-xs font-bold focus:outline-none dark:border-emerald-700 dark:bg-slate-800"
                        value={netTeachingValue(m)}
                        onChange={(e) => setPrefs((prev) => ({ ...prev, netTeachingOverrides: { ...prev.netTeachingOverrides, [m.key]: e.target.value } }))}
                      />
                    ) : (
                      fmtNum(netTeachingValue(m))
                    )}
                  </td>
                ))}
              </tr>

              {/* Auto-populated Rows from Campus Annual Calendar + Department/Class Form Entries */}
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  <td className="border border-slate-400 px-2 py-1.5 align-middle dark:border-slate-600">
                    <div className="font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      {r.en}
                      {r.source === "campus" && (
                        <span className="ml-1.5 rounded bg-indigo-50 px-1 py-0.5 text-[9px] font-medium text-indigo-700 print:hidden dark:bg-indigo-950/70 dark:text-indigo-200">
                          {tx("क्याम्पस", "Campus")}
                        </span>
                      )}
                    </div>
                    {r.ne && r.ne !== r.en && (
                      <div className="text-[10px] leading-snug text-slate-600 print:text-[8.5px] dark:text-slate-400">{r.ne}</div>
                    )}
                  </td>

                  {r.mode === "tba" ? (
                    <td colSpan={monthCols.length} className="border border-slate-400 px-3 py-1.5 text-center italic text-slate-700 dark:border-slate-600 dark:text-slate-300">
                      {r.tbaText || tx("सूचना पछि प्रकाशन हुने", "To be announced")}
                    </td>
                  ) : (
                    monthCols.map((m) => (
                      <td key={m.key} className="border border-slate-400 px-1 py-1 text-center align-middle font-semibold text-slate-800 num dark:border-slate-600 dark:text-slate-200">
                        {r.cells[m.key] ? fmtNum(r.cells[m.key]) : ""}
                      </td>
                    ))
                  )}
                </tr>
              ))}

              {rows.length === 0 && (
                <tr>
                  <td colSpan={monthCols.length + 1} className="border border-slate-400 px-4 py-6 text-center text-slate-500 dark:border-slate-600">
                    {tx("यस अवधिमा कुनै कार्यक्रम भेटिएन। 'कार्यक्रम र फाराम' ट्याबबाट थप्नुहोस्।", "No events found in this date range. Add entries from the Events Form tab.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer Signatures */}
        <div className="mt-8 grid grid-cols-2 gap-8 px-4 text-center text-xs print:mt-6 print:text-[10px]">
          <div>
            <div className="mx-auto mb-1 w-48 border-t border-slate-700 pt-1 dark:border-slate-300">
              {editingMeta ? (
                <input className="field h-7 text-center text-xs font-semibold" value={prefs.preparedBy} onChange={(e) => setPrefs((p) => ({ ...p, preparedBy: e.target.value }))} placeholder={tx("विभागीय प्रमुखको नाम", "HOD name")} />
              ) : (
                <div className="font-bold text-slate-900 dark:text-slate-100">{prefs.preparedBy ? `(${prefs.preparedBy})` : " "}</div>
              )}
              <div className="text-[11px] text-slate-600 print:text-[9px] dark:text-slate-400">{tx("तयार गर्ने (विभागीय प्रमुख) · Head of Department", "Head of Department")}</div>
            </div>
          </div>
          <div>
            <div className="mx-auto mb-1 w-48 border-t border-slate-700 pt-1 dark:border-slate-300">
              {editingMeta ? (
                <input className="field h-7 text-center text-xs font-semibold" value={prefs.approvedBy} onChange={(e) => setPrefs((p) => ({ ...p, approvedBy: e.target.value }))} placeholder={tx("क्याम्पस प्रमुखको नाम", "Campus Chief name")} />
              ) : (
                <div className="font-bold text-slate-900 dark:text-slate-100">{prefs.approvedBy ? `(${prefs.approvedBy})` : " "}</div>
              )}
              <div className="text-[11px] text-slate-600 print:text-[9px] dark:text-slate-400">{tx("प्रमाणित गर्ने (क्याम्पस प्रमुख) · Campus Chief", "Campus Chief")}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
