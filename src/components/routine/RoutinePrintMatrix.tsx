import { Fragment, useMemo } from "react";
import { useT } from "../../lib/i18n";
import type { DailyRoutine, RoutineEntry, RoutineRow, RoutineSlot } from "../../hooks/useDailyRoutines";
import { ReportLetterhead, useReportOrg } from "../reports/ReportLetterhead";

interface Props {
  routine: DailyRoutine;
  campusName: string;
  slots: RoutineSlot[];
  rows: RoutineRow[];
  entries: RoutineEntry[];
  yearFilter: string;
  editable?: boolean;
  onEditCell?: (row: RoutineRow, slot: RoutineSlot) => void;
}

export default function RoutinePrintMatrix({
  routine,
  campusName,
  slots,
  rows,
  entries,
  yearFilter,
  editable = false,
  onEditCell,
}: Props) {
  const { tx, pick } = useT();
  const org = useReportOrg();

  const visibleRows = useMemo(() => {
    if (!yearFilter) return rows;
    return rows.filter((r) => r.year_label === yearFilter);
  }, [rows, yearFilter]);

  const hasGroups = useMemo(() => visibleRows.some((r) => r.group_label.trim().length > 0), [visibleRows]);

  const entryMap = useMemo(() => {
    const m = new Map<string, RoutineEntry>();
    entries.forEach((e) => m.set(`${e.row_id}|${e.slot_id}`, e));
    return m;
  }, [entries]);

  // Pre-compute rowSpan for consecutive rows with the same year_label
  const yearSpans = useMemo(() => {
    const spans = new Map<number, number>();
    let i = 0;
    while (i < visibleRows.length) {
      const yr = visibleRows[i].year_label;
      let j = i + 1;
      while (j < visibleRows.length && visibleRows[j].year_label === yr) j++;
      spans.set(i, j - i);
      i = j;
    }
    return spans;
  }, [visibleRows]);

  const totalSubRows = visibleRows.length * 4;

  const detailLabels = [
    { key: "subject_name" as const, ne: "विषय", en: "Subjects" },
    { key: "code_no" as const, ne: "कोड नं.", en: "Code No" },
    { key: "room_no" as const, ne: "कोठा नं.", en: "Room No" },
    { key: "teacher_name" as const, ne: "शिक्षक", en: "Teacher" },
  ];

  return (
    <div className="print-sheet report-sheet routine-print-sheet rounded-xl border border-slate-300 border-t-4 border-t-indigo-600 bg-white p-4 text-slate-900 shadow-sm dark:border-slate-700 dark:bg-white dark:text-slate-900 sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none">
      {/* Official Letterhead (exact Monthly Report format with logo) */}
      <ReportLetterhead
        campusName={org ? pick(org.name, org.name_en) : campusName}
        campusAddress={org ? pick(org.address ?? "", org.address_en) || undefined : undefined}
        campusPhone={org?.phone ?? undefined}
        campusEmail={org?.email ?? undefined}
        campusWebsite={org?.website ?? undefined}
        campusLogo={org?.logo_url ?? undefined}
        title={`${routine.title}${routine.academic_year_label ? ` ${routine.academic_year_label}` : ""}`}
        metaLine={[routine.faculty_label, yearFilter ? tx(`कक्षा: ${yearFilter}`, `Class / Year: ${yearFilter}`) : ""].filter(Boolean).join(" · ") || undefined}
      />

      {/* Main Routine Matrix Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-slate-900 text-center text-[12px] leading-snug">
          <thead>
            <tr className="bg-slate-100 font-bold text-slate-900">
              <th className="border border-slate-900 px-2 py-2" colSpan={hasGroups ? 2 : 1}>
                {tx("वर्ष / कक्षा", "Year")}
              </th>
              <th className="border border-slate-900 px-2 py-2">{tx("विवरण", "Details")}</th>
              {slots.map((s) => (
                <th key={s.id} className="border border-slate-900 px-2 py-2 whitespace-nowrap">
                  <div className="text-[11px] font-bold">{s.time_range}</div>
                  {s.label && !s.is_break && (
                    <div className="text-[10px] font-normal text-slate-600">{s.label}</div>
                  )}
                </th>
              ))}
              <th className="border border-slate-900 px-2 py-2">
                <div>{tx("लागू मिति", "Effective From")}</div>
                {routine.effective_from && (
                  <div className="text-[10px] font-normal">({routine.effective_from})</div>
                )}
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={(hasGroups ? 4 : 3) + slots.length} className="border border-slate-900 px-4 py-8 text-slate-500">
                  {tx("कुनै कक्षा वा समूह थपिएको छैन। सम्पादन ट्याबबाट कक्षा/समूह थप्नुहोस्।", "No classes or groups added yet. Add rows in the Builder tab.")}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIdx) => {
                const isFirstOfYear = yearSpans.has(rowIdx);
                const yearGroupSize = yearSpans.get(rowIdx) ?? 1;
                const effectiveText =
                  row.effective_from ||
                  visibleRows.slice(rowIdx, rowIdx + yearGroupSize).find((r) => r.effective_from)?.effective_from ||
                  routine.effective_from;

                return (
                  <Fragment key={row.id}>
                    {detailLabels.map((dl, subIdx) => (
                      <tr key={`${row.id}-${dl.key}`}>
                        {/* Year cell spanning across all its groups and 4 detail sub-rows */}
                        {isFirstOfYear && subIdx === 0 && (
                          <td
                            rowSpan={yearGroupSize * 4}
                            className="border border-slate-900 px-2 py-2 font-bold align-middle whitespace-nowrap"
                          >
                            {row.year_label}
                          </td>
                        )}

                        {/* Optional Group/Section cell spanning 4 detail sub-rows */}
                        {hasGroups && subIdx === 0 && (
                          <td
                            rowSpan={4}
                            className="border border-slate-900 px-2 py-2 font-semibold align-middle whitespace-nowrap"
                          >
                            {row.group_label || "—"}
                          </td>
                        )}

                        {/* Details label */}
                        <td className="border border-slate-900 bg-slate-50/70 px-2 py-1 text-left font-semibold whitespace-nowrap">
                          {tx(dl.ne, dl.en)}
                        </td>

                        {/* Period & Break cells */}
                        {slots.map((slot) => {
                          if (slot.is_break) {
                            if (rowIdx === 0 && subIdx === 0) {
                              return (
                                <td
                                  key={slot.id}
                                  rowSpan={totalSubRows}
                                  className="border border-slate-900 bg-slate-100/80 px-1 py-2 font-bold align-middle tracking-widest text-slate-800"
                                >
                                  <div className="mx-auto [writing-mode:vertical-rl] rotate-180 text-sm font-bold">
                                    {slot.label || tx("ब्रेक", "Break")}
                                  </div>
                                </td>
                              );
                            }
                            return null;
                          }
                          const entry = entryMap.get(`${row.id}|${slot.id}`);
                          const val = entry ? entry[dl.key] : "";
                          return (
                            <td
                              key={slot.id}
                              onClick={editable && onEditCell ? () => onEditCell(row, slot) : undefined}
                              className={`border border-slate-900 px-2 py-1 whitespace-nowrap ${
                                dl.key === "subject_name" ? "font-semibold" : ""
                              } ${
                                editable && onEditCell
                                  ? "cursor-pointer hover:bg-indigo-50"
                                  : ""
                              }`}
                              title={editable ? tx("सम्पादन गर्न क्लिक गर्नुहोस्", "Click to edit") : undefined}
                            >
                              {val || ""}
                            </td>
                          );
                        })}

                        {/* Effective From column merged per Year */}
                        {isFirstOfYear && subIdx === 0 && (
                          <td
                            rowSpan={yearGroupSize * 4}
                            className="border border-slate-900 px-2 py-2 text-[11px] font-medium align-middle"
                          >
                            {effectiveText || "—"}
                          </td>
                        )}
                      </tr>
                    ))}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Note */}
      {routine.note && (
        <p className="mt-3 text-[11px] text-slate-800">
          <span className="font-bold">{tx("द्रष्टव्य: ", "Note: ")}</span>
          {routine.note}
        </p>
      )}

      {/* 3 Official Signature Blocks */}
      <div className="mt-10 grid grid-cols-3 gap-6 text-center text-xs text-slate-900">
        <div>
          <div className="mx-auto mb-1 w-40 border-b border-dotted border-slate-700" />
          {routine.sig_left_name && <div className="font-bold">({routine.sig_left_name})</div>}
          <div className="font-semibold">{routine.sig_left_title || tx("विभागीय प्रमुख", "Head of Department")}</div>
        </div>
        <div>
          <div className="mx-auto mb-1 w-40 border-b border-dotted border-slate-700" />
          {routine.sig_mid_name && <div className="font-bold">({routine.sig_mid_name})</div>}
          <div className="font-semibold">{routine.sig_mid_title || tx("सहायक क्याम्पस प्रमुख", "Assistant Campus Chief")}</div>
        </div>
        <div>
          <div className="mx-auto mb-1 w-40 border-b border-dotted border-slate-700" />
          {routine.sig_right_name && <div className="font-bold">({routine.sig_right_name})</div>}
          <div className="font-semibold">{routine.sig_right_title || tx("क्याम्पस प्रमुख", "Campus Chief")}</div>
        </div>
      </div>

      <style>{`
        @media print {
          @page { size: landscape; margin: 8mm; }
          body * { visibility: hidden; }
          .routine-print-sheet, .routine-print-sheet * { visibility: visible; }
          .routine-print-sheet {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
