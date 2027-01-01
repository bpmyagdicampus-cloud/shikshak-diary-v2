import { Fragment, useMemo } from "react";
import { useT } from "../../lib/i18n";
import type { DailyRoutine, RoutineEntry, RoutineRow, RoutineSlot } from "../../hooks/useDailyRoutines";
import { entryMatchesDay, formatDaysBadge, ROUTINE_WEEKDAYS } from "../../lib/routineDays";
import { ReportLetterhead, useReportOrg } from "../reports/ReportLetterhead";

interface Props {
  routine: DailyRoutine;
  campusName: string;
  slots: RoutineSlot[];
  rows: RoutineRow[];
  entries: RoutineEntry[];
  yearFilter: string;
  dayFilter?: number | null;
  layoutMode?: "compact" | "daywise";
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
  dayFilter = null,
  layoutMode = "compact",
  editable = false,
  onEditCell,
}: Props) {
  const { tx, lang, pick } = useT();
  const org = useReportOrg();

  const visibleRows = useMemo(() => {
    if (!yearFilter) return rows;
    return rows.filter((r) => r.year_label === yearFilter);
  }, [rows, yearFilter]);

  const hasGroups = useMemo(() => visibleRows.some((r) => r.group_label.trim().length > 0), [visibleRows]);

  // एउटै (row, slot) कोठामा १ (Fixed) वा बहु-बार (Day-wise) प्रविष्टिहरू समूहबद्ध गर्ने
  const entryListMap = useMemo(() => {
    const m = new Map<string, RoutineEntry[]>();
    for (const e of entries) {
      if (dayFilter !== null && !entryMatchesDay(e.days_of_week, dayFilter)) continue;
      const key = `${e.row_id}|${e.slot_id}`;
      const list = m.get(key) ?? [];
      list.push(e);
      m.set(key, list);
    }
    for (const list of m.values()) {
      list.sort((a, b) => {
        const da = a.days_of_week?.[0] ?? -1;
        const db = b.days_of_week?.[0] ?? -1;
        return da - db;
      });
    }
    return m;
  }, [entries, dayFilter]);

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

  const totalSubRows = visibleRows.length * 2;

  const detailLabels = [
    { key: "subject" as const, ne: "विषय (कोड)", en: "Subject (Code)" },
    { key: "teacher" as const, ne: "शिक्षक / कोठा", en: "Teacher / Room" },
  ];

  const dayFilterLabel =
    dayFilter !== null && ROUTINE_WEEKDAYS[dayFilter]
      ? tx(`बार: ${ROUTINE_WEEKDAYS[dayFilter].ne}`, `Day: ${ROUTINE_WEEKDAYS[dayFilter].en}`)
      : "";

  const workingDays = useMemo(() => {
    if (dayFilter !== null) return [dayFilter];
    const usedDays = new Set<number>();
    let hasSpecific = false;
    for (const e of entries) {
      if (e.days_of_week && e.days_of_week.length > 0) {
        hasSpecific = true;
        e.days_of_week.forEach((d) => usedDays.add(d));
      }
    }
    if (hasSpecific) {
      const base = usedDays.has(0) ? [0, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5];
      if (usedDays.has(6)) base.push(6);
      return base;
    }
    return [0, 1, 2, 3, 4, 5];
  }, [entries, dayFilter]);

  const fullDayLabel = (d: number) => {
    if (d === 0) return tx("आइतबार", "Sunday");
    if (d === 1) return tx("सोमबार", "Monday");
    if (d === 2) return tx("मंगलबार", "Tuesday");
    if (d === 3) return tx("बुधबार", "Wednesday");
    if (d === 4) return tx("बिहीबार", "Thursday");
    if (d === 5) return tx("शुक्रबार", "Friday");
    return tx("शनिबार", "Saturday");
  };

  const totalDaywiseRows = visibleRows.length * workingDays.length;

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
        metaLine={[
          routine.faculty_label,
          yearFilter ? tx(`कक्षा: ${yearFilter}`, `Class / Year: ${yearFilter}`) : "",
          dayFilterLabel,
        ].filter(Boolean).join(" · ") || undefined}
      />

      {/* Main Routine Matrix Table */}
      <div className="overflow-x-auto">
        {layoutMode === "daywise" ? (
          <table className="w-full border-collapse border border-slate-900 text-center text-[12px] leading-snug">
            <thead>
              <tr className="bg-slate-100 font-bold text-slate-900">
                <th rowSpan={2} className="border border-slate-900 px-2 py-2 align-middle">
                  {tx("सेमेस्टर / कक्षा", "Semester (Batch)")}
                </th>
                <th rowSpan={2} className="border border-slate-900 px-2 py-2 align-middle">
                  {tx("बार", "Days")}
                </th>
                {slots.map((s) =>
                  s.is_break ? (
                    <th key={s.id} rowSpan={2} className="border border-slate-900 px-1.5 py-2 align-middle">
                      <div className="text-[11px] font-bold">{s.time_range}</div>
                      <div className="text-[10px] font-normal">{s.label || tx("ब्रेक", "Break")}</div>
                    </th>
                  ) : (
                    <th key={s.id} colSpan={2} className="border border-slate-900 px-2 py-1.5 whitespace-nowrap">
                      <div className="text-[11px] font-bold">{tx("समय:", "Time:")} {s.time_range}</div>
                    </th>
                  ),
                )}
                <th rowSpan={2} className="border border-slate-900 px-2 py-2 align-middle">
                  {tx("कैफियत", "Remarks")}
                </th>
              </tr>
              <tr className="bg-slate-50 font-semibold text-slate-900">
                {slots.map((s) =>
                  s.is_break ? null : (
                    <Fragment key={`${s.id}-sub`}>
                      <th className="border border-slate-900 px-1.5 py-1 text-[11px]">{tx("शिक्षक", "Teacher")}</th>
                      <th className="border border-slate-900 px-1.5 py-1 text-[11px]">{tx("विषय", "Subject")}</th>
                    </Fragment>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={3 + slots.reduce((acc, s) => acc + (s.is_break ? 1 : 2), 0)}
                    className="border border-slate-900 px-4 py-8 text-slate-500"
                  >
                    {tx("कुनै कक्षा वा समूह थपिएको छैन। सम्पादन ट्याबबाट कक्षा/समूह थप्नुहोस्।", "No classes or groups added yet. Add rows in the Builder tab.")}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, rowIdx) => {
                  const rowEntries = entries.filter((e) => e.row_id === row.id);
                  const roomLabel = row.default_room || rowEntries.find((e) => e.room_no.trim())?.room_no || "";
                  const effectiveText = row.effective_from || routine.effective_from;

                  return (
                    <Fragment key={row.id}>
                      {workingDays.map((dayId, dayIdx) => (
                        <tr key={`${row.id}-d${dayId}`}>
                          {dayIdx === 0 && (
                            <td
                              rowSpan={workingDays.length}
                              className="border border-slate-900 px-2 py-2 font-bold align-middle"
                            >
                              <div>{row.year_label}</div>
                              {row.group_label && <div className="text-[11px] font-semibold">({row.group_label})</div>}
                              {roomLabel && (
                                <div className="mt-0.5 text-[11px] font-semibold">
                                  ({tx("कोठा नं.", "Room No.")} {roomLabel})
                                </div>
                              )}
                            </td>
                          )}

                          <td className="border border-slate-900 bg-slate-50/70 px-2 py-1.5 text-left font-semibold whitespace-nowrap">
                            {fullDayLabel(dayId)}
                          </td>

                          {slots.map((slot) => {
                            if (slot.is_break) {
                              if (rowIdx === 0 && dayIdx === 0) {
                                return (
                                  <td
                                    key={slot.id}
                                    rowSpan={totalDaywiseRows}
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

                            const matched = rowEntries.find(
                              (e) => e.slot_id === slot.id && entryMatchesDay(e.days_of_week, dayId),
                            );
                            return (
                              <Fragment key={`${slot.id}-c`}>
                                <td
                                  onClick={editable && onEditCell ? () => onEditCell(row, slot) : undefined}
                                  className={`border border-slate-900 px-1.5 py-1.5 font-semibold whitespace-nowrap ${
                                    editable && onEditCell ? "cursor-pointer hover:bg-indigo-50" : ""
                                  }`}
                                >
                                  {matched?.teacher_name || ""}
                                </td>
                                <td
                                  onClick={editable && onEditCell ? () => onEditCell(row, slot) : undefined}
                                  className={`border border-slate-900 px-2 py-1.5 ${
                                    editable && onEditCell ? "cursor-pointer hover:bg-indigo-50" : ""
                                  }`}
                                >
                                  {matched ? (
                                    <div>
                                      <div className="font-semibold">{matched.subject_name}</div>
                                      {matched.code_no && (
                                        <div className="text-[11px] font-medium text-slate-700">({matched.code_no})</div>
                                      )}
                                    </div>
                                  ) : (
                                    ""
                                  )}
                                </td>
                              </Fragment>
                            );
                          })}

                          {dayIdx === 0 && (
                            <td
                              rowSpan={workingDays.length}
                              className="border border-slate-900 px-2 py-2 text-[11px] font-medium align-middle"
                            >
                              {effectiveText ? (
                                <div>
                                  <div>{tx("लागू मिति", "Effective from")}</div>
                                  <div className="font-semibold">{effectiveText}</div>
                                </div>
                              ) : (
                                "—"
                              )}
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
        ) : (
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
                            rowSpan={yearGroupSize * 2}
                            className="border border-slate-900 px-2 py-2 font-bold align-middle whitespace-nowrap"
                          >
                            {row.year_label}
                          </td>
                        )}

                        {/* Optional Group/Section cell spanning 4 detail sub-rows */}
                        {hasGroups && subIdx === 0 && (
                          <td
                            rowSpan={2}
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
                          const cellEntries = entryListMap.get(`${row.id}|${slot.id}`) ?? [];
                          const renderEntryPart = (ce: RoutineEntry, multi: boolean) => {
                            const badge = dayFilter === null ? formatDaysBadge(ce.days_of_week, lang) : "";
                            if (dl.key === "subject") {
                              return (
                                <>
                                  {badge && (
                                    <span className="mr-1 inline-block rounded bg-indigo-50 px-1 text-[9.5px] font-bold text-indigo-800 print:border print:border-slate-500 print:bg-transparent print:text-slate-900">
                                      {multi ? `${badge}:` : badge}
                                    </span>
                                  )}
                                  <span>{ce.subject_name || "—"}</span>
                                  {ce.code_no && (
                                    <span className="ml-1 font-normal text-slate-600 print:text-slate-800">
                                      ({ce.code_no})
                                    </span>
                                  )}
                                </>
                              );
                            }
                            const teacherPart = ce.teacher_name || "";
                            const roomPart = ce.room_no ? `${tx("कोठा", "R")}: ${ce.room_no}` : "";
                            if (!teacherPart && !roomPart) return <span>—</span>;
                            return (
                              <>
                                {teacherPart && <span>{teacherPart}</span>}
                                {teacherPart && roomPart && <span className="mx-1 text-slate-400">·</span>}
                                {roomPart && <span className="text-[11px] font-medium text-slate-600 print:text-slate-800">{roomPart}</span>}
                              </>
                            );
                          };
                          return (
                            <td
                              key={slot.id}
                              onClick={editable && onEditCell ? () => onEditCell(row, slot) : undefined}
                              className={`border border-slate-900 px-1.5 py-1 ${
                                dl.key === "subject" ? "font-semibold" : ""
                              } ${
                                editable && onEditCell
                                  ? "cursor-pointer hover:bg-indigo-50"
                                  : ""
                              }`}
                              title={editable ? tx("सम्पादन गर्न क्लिक गर्नुहोस्", "Click to edit") : undefined}
                            >
                              {cellEntries.length === 0 ? (
                                ""
                              ) : cellEntries.length === 1 ? (
                                <span>{renderEntryPart(cellEntries[0], false)}</span>
                              ) : (
                                <div className="divide-y divide-slate-300">
                                  {cellEntries.map((ce) => (
                                    <div key={ce.id} className="py-0.5 first:pt-0 last:pb-0">
                                      {renderEntryPart(ce, true)}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          );
                        })}

                        {/* Effective From column merged per Year */}
                        {isFirstOfYear && subIdx === 0 && (
                          <td
                            rowSpan={yearGroupSize * 2}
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
        )}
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
