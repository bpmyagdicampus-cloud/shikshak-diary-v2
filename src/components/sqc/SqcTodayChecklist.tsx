import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Clock, Sparkles, XCircle, ChevronDown, ChevronUp, Send } from "lucide-react";
import { useT } from "../../lib/i18n";
import { todayIso } from "../../lib/calendarDays";
import { logAudit } from "../../lib/audit";
import type {
  RoutinePeriodCard,
  SqcClassOption,
  SqcLogDraft,
  SqcLogRow,
  TeacherStatus,
} from "../../hooks/useSqc";

interface Props {
  routineCards: RoutinePeriodCard[];
  options: SqcClassOption[];
  logs: SqcLogRow[];
  onSaveLog: (d: SqcLogDraft) => Promise<string | null>;
}

export default function SqcTodayChecklist({ routineCards, options, logs, onSaveLog }: Props) {
  const { tx } = useT();
  const [date, setDate] = useState(todayIso());
  const [selectedRowKey, setSelectedRowKey] = useState("");
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [busySlotId, setBusySlotId] = useState<string | null>(null);

  // Expanded detail fields
  const [status, setStatus] = useState<TeacherStatus>("taught");
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  const [present, setPresent] = useState("");
  const [total, setTotal] = useState("");
  const [topic, setTopic] = useState("");
  const [issueNote, setIssueNote] = useState("");

  // Unique Class/Group rows present in Daily Class Routine
  const rowChoices = useMemo(() => {
    const m = new Map<string, { key: string; label: string; classId: string | null; sectionId: string | null }>();
    routineCards.forEach((c) => {
      if (!m.has(c.rowId)) {
        m.set(c.rowId, {
          key: c.rowId,
          label: `${c.yearLabel}${c.groupLabel ? ` (${c.groupLabel})` : ""}`,
          classId: c.classId,
          sectionId: c.sectionId,
        });
      }
    });
    return Array.from(m.values());
  }, [routineCards]);

  const activeRowKey = selectedRowKey || rowChoices[0]?.key || "";
  const cardsForRow = useMemo(
    () => routineCards.filter((c) => c.rowId === activeRowKey).sort((a, b) => a.periodNo - b.periodNo),
    [routineCards, activeRowKey],
  );

  // Resolve matching (classSubjectId, sectionId) for a routine card
  const resolveTarget = (card: RoutinePeriodCard): { classSubjectId: string; sectionId: string } | null => {
    if (card.classSubjectId && card.sectionId) {
      return { classSubjectId: card.classSubjectId, sectionId: card.sectionId };
    }
    if (card.classSubjectId) {
      const m = options.find((o) => o.classSubjectId === card.classSubjectId);
      if (m) return { classSubjectId: m.classSubjectId, sectionId: m.sectionId };
    }
    if (card.classId) {
      const m = options.find(
        (o) =>
          o.classId === card.classId &&
          o.subjectName.toLowerCase().includes(card.subjectName.trim().toLowerCase()),
      ) ?? options.find((o) => o.classId === card.classId);
      if (m) return { classSubjectId: m.classSubjectId, sectionId: m.sectionId };
    }
    return null;
  };

  const findExistingLog = (card: RoutinePeriodCard): SqcLogRow | undefined => {
    const target = resolveTarget(card);
    if (!target) return undefined;
    return logs.find(
      (l) =>
        l.logDate === date &&
        l.periodNo === card.periodNo &&
        l.classSubjectId === target.classSubjectId &&
        l.sectionId === target.sectionId,
    );
  };

  const quickSubmit = async (card: RoutinePeriodCard, quickStatus: TeacherStatus) => {
    const target = resolveTarget(card);
    if (!target) {
      toast.error(tx("यो रूटिन कक्ष सफ्टवेयरको कक्षा-विषयसँग जोडिएको छैन। स्मार्ट बिल्डरमा विषय छान्नुहोस्।", "This routine cell is not linked to a campus class-subject yet."));
      return;
    }
    setBusySlotId(card.slotId);
    const err = await onSaveLog({
      classSubjectId: target.classSubjectId,
      sectionId: target.sectionId,
      logDate: date,
      periodNo: card.periodNo,
      teacherStatus: quickStatus,
      scheduledStart: card.start24 || "06:30",
      scheduledEnd: card.end24 || "",
      actualArrival: quickStatus === "taught" ? card.start24 || "06:30" : "",
      actualDeparture: quickStatus === "taught" ? card.end24 || "" : "",
      topicCovered: "",
      creativeActivities: "",
      qualityRating: quickStatus === "taught" ? 5 : 3,
      remarks: "",
      issueNote: "",
    });
    setBusySlotId(null);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx(`घण्टी ${card.periodNo} (${card.subjectName}) तुरुन्त दर्ता भयो।`, `Period ${card.periodNo} (${card.subjectName}) logged.`));
    void logAudit({
      action: "create",
      entityType: "sqc_log",
      summary: `One-tap SQC ${date} P${card.periodNo} (${quickStatus})`,
    });
  };

  const openExpand = (card: RoutinePeriodCard) => {
    if (expandedSlotId === card.slotId) {
      setExpandedSlotId(null);
      return;
    }
    setExpandedSlotId(card.slotId);
    setStatus("taught");
    setArrival(card.start24 || "06:30");
    setDeparture(card.end24 || "07:15");
    setPresent("");
    setTotal("");
    setTopic("");
    setIssueNote("");
  };

  const submitExpanded = async (card: RoutinePeriodCard) => {
    const target = resolveTarget(card);
    if (!target) {
      toast.error(tx("यो रूटिन कक्ष सफ्टवेयरको कक्षा-विषयसँग जोडिएको छैन।", "This routine cell is not linked to a class-subject."));
      return;
    }
    setBusySlotId(card.slotId);
    const err = await onSaveLog({
      classSubjectId: target.classSubjectId,
      sectionId: target.sectionId,
      logDate: date,
      periodNo: card.periodNo,
      teacherStatus: status,
      scheduledStart: card.start24 || "06:30",
      scheduledEnd: card.end24 || "",
      actualArrival: arrival,
      actualDeparture: departure,
      presentStudents: present ? Number(present) : null,
      totalStudents: total ? Number(total) : null,
      topicCovered: topic,
      creativeActivities: "",
      qualityRating: 4,
      remarks: "",
      issueNote,
    });
    setBusySlotId(null);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx(`घण्टी ${card.periodNo} विस्तृत रूपमा दर्ता भयो।`, `Period ${card.periodNo} saved.`));
    setExpandedSlotId(null);
  };

  if (!rowChoices.length) return null;

  return (
    <div className="card space-y-4 border-indigo-200/80 dark:border-indigo-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-indigo-900 dark:text-indigo-200">
            <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            {tx("आजको रूटिन चेकलिस्ट (१-ट्याप SQC)", "Today's Routine Checklist (One-Tap SQC)")}
          </h2>
          <p className="text-xs text-slate-500">
            {tx("दैनिक कक्षा तालिकाबाट आजका घण्टीहरू स्वतः आएका छन् — एक क्लिकमा दर्ता गर्नुहोस्।", "Periods are auto-loaded from the Daily Class Routine — log in one tap.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="field w-48 py-1.5 text-xs font-medium"
            value={activeRowKey}
            onChange={(e) => setSelectedRowKey(e.target.value)}
          >
            {rowChoices.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
          <input type="date" className="field w-36 py-1.5 text-xs" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {cardsForRow.map((card) => {
          const existing = findExistingLog(card);
          const isExpanded = expandedSlotId === card.slotId;
          const busy = busySlotId === card.slotId;

          return (
            <div
              key={card.slotId}
              className={`rounded-xl border p-3.5 transition-all ${
                existing
                  ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20"
                  : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{`P${card.periodNo}`} · {card.timeRange}</span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {card.subjectName}
                    {card.codeNo && <span className="ml-1 text-xs font-normal text-slate-500">({card.codeNo})</span>}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {card.teacherName || tx("शिक्षक नतोकिएको", "Teacher TBD")}
                    {card.roomNo ? ` · ${tx("कोठा", "Room")} ${card.roomNo}` : ""}
                  </div>
                </div>
                {existing && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {tx("दर्ता भयो", "Logged")}
                  </span>
                )}
              </div>

              {!existing && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => quickSubmit(card, "taught")}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {tx("समयमै भयो", "On Time")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => quickSubmit(card, "not_taught")}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" /> {tx("भएन", "Not Held")}
                  </button>
                  <button
                    type="button"
                    onClick={() => openExpand(card)}
                    className="btn-ghost px-2 py-1.5 text-xs"
                    title={tx("समय / उपस्थिति / समस्या भर्नुहोस्", "Edit time / attendance / issue")}
                  >
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                </div>
              )}

              {isExpanded && !existing && (
                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-700">
                  <div className="grid grid-cols-2 gap-2">
                    <select className="field col-span-2 py-1 text-xs" value={status} onChange={(e) => setStatus(e.target.value as TeacherStatus)}>
                      <option value="taught">{tx("पढाइ भयो", "Taught")}</option>
                      <option value="not_taught">{tx("पढाइ भएन", "Not taught")}</option>
                      <option value="substitute">{tx("वैकल्पिक शिक्षक", "Substitute")}</option>
                      <option value="cancelled">{tx("रद्द", "Cancelled")}</option>
                    </select>
                    <input type="time" className="field py-1 text-xs" value={arrival} onChange={(e) => setArrival(e.target.value)} title={tx("आगमन", "Arrival")} />
                    <input type="time" className="field py-1 text-xs" value={departure} onChange={(e) => setDeparture(e.target.value)} title={tx("प्रस्थान", "Departure")} />
                    <input type="number" min={0} className="field py-1 text-xs" placeholder={tx("उपस्थित", "Present")} value={present} onChange={(e) => setPresent(e.target.value)} />
                    <input type="number" min={0} className="field py-1 text-xs" placeholder={tx("कुल विद्यार्थी", "Total")} value={total} onChange={(e) => setTotal(e.target.value)} />
                  </div>
                  <input className="field py-1 text-xs" placeholder={tx("पढाइएको विषयवस्तु", "Topic covered")} value={topic} onChange={(e) => setTopic(e.target.value)} />
                  <input className="field py-1 text-xs" placeholder={tx("कुनै समस्या / सुझाव (वैकल्पिक)", "Issue / request (optional)")} value={issueNote} onChange={(e) => setIssueNote(e.target.value)} />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitExpanded(card)}
                    className="btn w-full justify-center py-1.5 text-xs"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" /> {tx("विस्तृत सेभ गर्नुहोस्", "Save details")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
