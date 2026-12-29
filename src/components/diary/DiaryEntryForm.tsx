import type { FormEvent } from "react";
import { useState } from "react";
import { CheckCircle2, XCircle, ChevronDown, ChevronUp, Save, X, Users, QrCode } from "lucide-react";
import QrAttendanceModal from "./QrAttendanceModal";
import { useT } from "../../lib/i18n";
import { bsToAdIso } from "../../lib/dates";
import {
  bsFromIso,
  isValidBs,
  CLASS_ACTIVITIES,
  NOT_HELD_REASONS,
  MAX_LH,
  type DiaryDraft,
  type MyClassSubject,
  type NotHeldReason,
} from "../../hooks/useDiary";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";

export interface DiaryEntryFormProps {
  options: MyClassSubject[];
  draft: DiaryDraft;
  onChange: (patch: Partial<DiaryDraft>) => void;
  onSubmit: () => void;
  onCancel: () => void;
  busy: boolean;
  editing: boolean;
  errorText: string | null;
  errors?: Record<string, string>;
  sections: { id: string; name: string }[];
  roster: { id: string; code: string; name: string; roll: string; sectionName: string }[];
  attendance: Record<string, boolean>;
  onAttendance: (m: Record<string, boolean>) => void;
  onSection: (id: string | null) => void;
  wholeClass: boolean;
  onWholeClass: (v: boolean) => void;
  onAttendanceTaken: (v: boolean) => void;
  rosterLoading: boolean;
}

const INPUT = "field min-h-[38px] py-1.5 text-sm";
const LABEL = "field-label";

export default function DiaryEntryForm({
  options,
  draft,
  onChange,
  onSubmit,
  onCancel,
  busy,
  editing,
  errorText,
  errors = {},
  sections,
  roster,
  attendance,
  onAttendance,
  onSection,
  wholeClass,
  onWholeClass,
  onAttendanceTaken,
  rosterLoading,
}: DiaryEntryFormProps) {
  const { tx, pick } = useT();
  const [moreOpen, setMoreOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const classHeld = draft.classHeld !== false;
  const notHeldReason = draft.notHeldReason ?? "";
  const notHeldNote = draft.notHeldNote ?? "";

  const allowAttendance =
    classHeld ||
    notHeldReason === "Exam" ||
    notHeldReason === "Program";

  const bsIso = isValidBs(draft.bs) ? bsToAdIso(draft.bs.year, draft.bs.month, draft.bs.day) : "";
  const setDateIso = (iso: string) => {
    if (!iso) return;
    onChange({ bs: bsFromIso(iso) });
  };

  const toggleActivity = (code: string) =>
    onChange({
      activities: draft.activities.includes(code)
        ? draft.activities.filter((c) => c !== code)
        : [...draft.activities, code],
    });

  const handleClassHeldToggle = (held: boolean) => {
    if (held) {
      onChange({
        classHeld: true,
        notHeldReason: "",
        notHeldNote: "",
        lh: draft.lh === 0 ? 1 : draft.lh,
      });
    } else {
      onChange({
        classHeld: false,
        notHeldReason: notHeldReason || "Program",
        lh: 0,
      });
    }
  };

  const handleReasonSelect = (reason: NotHeldReason) => {
    const canTakeAtt = reason === "Exam" || reason === "Program";
    onChange({
      notHeldReason: reason,
      lh: 0,
      attendanceTaken: canTakeAtt ? draft.attendanceTaken : false,
      attendance: canTakeAtt ? draft.attendance : {},
      totalStudents: canTakeAtt ? draft.totalStudents : 0,
      presentCount: canTakeAtt ? draft.presentCount : 0,
      absentCount: canTakeAtt ? draft.absentCount : 0,
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form
      onSubmit={submit}
      className="overflow-hidden rounded-2xl border border-indigo-200/90 border-t-4 border-t-indigo-600 bg-white shadow-md dark:border-slate-800 dark:border-t-indigo-500 dark:bg-slate-900"
    >
      {/* Form Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-gradient-to-r from-indigo-50/80 via-white to-slate-50 px-4 py-3 sm:px-5 dark:border-slate-800 dark:from-indigo-950/40 dark:via-slate-900 dark:to-slate-900">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          {editing ? tx("दैनिक डायरी सम्पादन", "Edit Daily Diary") : tx("नयाँ दैनिक कक्षा डायरी", "New Daily Class Diary")}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          aria-label={tx("बन्द गर्नुहोस्", "Close")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {/* Row 1 (Laptop single horizontal line): Subject + Date + LH */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
          <div className="md:col-span-6">
            <label className={LABEL} htmlFor="diary-class">{tx("कक्षा र विषय *", "Class & Subject *")}</label>
            <select
              id="diary-class"
              className={INPUT}
              required
              value={draft.classSubjectId}
              onChange={(e) => onChange({ classSubjectId: e.target.value })}
            >
              <option value="">{tx("कक्षा र विषय छान्नुहोस्", "Select class & subject")}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {pick(o.classNameNe, o.classNameEn)} · {pick(o.subjectNameNe, o.subjectNameEn)}
                </option>
              ))}
            </select>
            <FieldError code={errors.classSubjectId} />
          </div>

          <div className="md:col-span-4">
            <BsDateInput label={tx("मिति (BS) *", "Date (BS) *")} value={bsIso} onChange={setDateIso} />
          </div>

          <div className="md:col-span-2">
            <label className={LABEL} htmlFor="diary-lh">{tx("लेक्चर आवर (LH) *", "Lecture Hr (LH) *")}</label>
            <input
              id="diary-lh"
              className={`${INPUT} num`}
              type="number"
              min={classHeld ? 0.5 : 0}
              max={MAX_LH}
              step={0.5}
              required
              value={draft.lh}
              onChange={(e) => onChange({ lh: Number(e.target.value) })}
            />
            <FieldError code={errors.lh} />
          </div>
        </div>

        {/* Row 2: Class Held / Not Held toggle + Conditional Reason & Short Note */}
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {tx("कक्षा स्थिति:", "Class Status:")}
            </span>
            <button
              type="button"
              aria-pressed={classHeld}
              onClick={() => handleClassHeldToggle(true)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-all ${
                classHeld
                  ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("पढाइ भयो", "Class Held")}
            </button>
            <button
              type="button"
              aria-pressed={!classHeld}
              onClick={() => handleClassHeldToggle(false)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-all ${
                !classHeld
                  ? "border-amber-600 bg-amber-600 text-white shadow-xs"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("पढाइ भएन", "Not Held")}
            </button>
          </div>

          {!classHeld && (
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 md:grid-cols-12 dark:border-slate-700">
              <div className="md:col-span-7">
                <p className={LABEL}>{tx("नहुनुको कारण छान्नुहोस् *", "Select reason *")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {NOT_HELD_REASONS.map((r) => {
                    const active = notHeldReason === r.code;
                    return (
                      <button
                        key={r.code}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleReasonSelect(r.code)}
                        className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                          active
                            ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {tx(r.ne, r.en)}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="md:col-span-5">
                <label className={LABEL} htmlFor="diary-nh-note">
                  {tx("छोटो टिप्पणी (रिपोर्टको Activity मा देखिने)", "Short note (shown in Report Activity)")}
                </label>
                <input
                  id="diary-nh-note"
                  className={INPUT}
                  value={notHeldNote}
                  onChange={(e) => onChange({ notHeldNote: e.target.value })}
                  placeholder={tx("जस्तै: आन्तरिक परीक्षा / वार्षिक दिवस", "e.g. Internal exam / Annual day")}
                />
              </div>
            </div>
          )}
        </div>

        {/* Row 3: Lesson Details (when Class Held) */}
        {classHeld && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
              <div className="md:col-span-4">
                <label className={LABEL} htmlFor="diary-unit">{tx("एकाइ (Unit)", "Unit")}</label>
                <input
                  id="diary-unit"
                  className={INPUT}
                  placeholder={tx("जस्तै: Unit 2", "e.g. Unit 2")}
                  value={draft.unit}
                  onChange={(e) => onChange({ unit: e.target.value })}
                />
              </div>
              <div className="md:col-span-8">
                <label className={LABEL} htmlFor="diary-topic">{tx("पढाएको शीर्षक *", "Topic taught *")}</label>
                <input
                  id="diary-topic"
                  className={INPUT}
                  required
                  value={draft.topic}
                  onChange={(e) => onChange({ topic: e.target.value })}
                  placeholder={tx("आज पढाएको मुख्य विषयवस्तु...", "Main topic taught today...")}
                />
                <FieldError code={errors.topic} />
              </div>
            </div>

            <div>
              <p className={LABEL}>{tx("कक्षा क्रियाकलाप (मासिक प्रतिवेदनका लागि)", "Class activities (for monthly report)")}</p>
              <div className="flex flex-wrap gap-1.5">
                {CLASS_ACTIVITIES.map((a) => {
                  const on = draft.activities.includes(a.code);
                  return (
                    <button
                      key={a.code}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleActivity(a.code)}
                      className={`min-h-[32px] rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        on
                          ? "border-indigo-600 bg-indigo-600 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      }`}
                    >
                      {a.code} · {tx(a.ne, a.en)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Row 4: Section & Student Attendance (Shown if Class Held OR Exam / Program) */}
        {allowAttendance && (
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-3 dark:border-slate-800 dark:bg-slate-800/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {tx("सेक्सन र विद्यार्थी उपस्थिति", "Section & Student Attendance")}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded accent-indigo-600"
                  checked={draft.attendanceTaken}
                  onChange={(e) => onAttendanceTaken(e.target.checked)}
                />
                {tx("व्यक्तिगत विद्यार्थी हाजिरी लिनुहोस्", "Take individual student attendance")}
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-5">
                <label className={LABEL} htmlFor="diary-section">{tx("सेक्सन", "Section")}</label>
                <select
                  id="diary-section"
                  className={INPUT}
                  disabled={wholeClass}
                  value={draft.sectionId ?? ""}
                  onChange={(e) => onSection(e.target.value || null)}
                >
                  <option value="">{tx("सेक्सन छान्नुहोस्", "Select section")}</option>
                  {sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  aria-pressed={wholeClass}
                  onClick={() => onWholeClass(!wholeClass)}
                  className={`min-h-[38px] w-full rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                    wholeClass
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {wholeClass ? tx("पूरै कक्षा ✓", "Whole class ✓") : tx("पूरै कक्षा", "Whole class")}
                </button>
              </div>
              {!draft.attendanceTaken && (
                <div className="grid grid-cols-3 gap-2 sm:col-span-4">
                  <div>
                    <label className={LABEL} htmlFor="diary-present">{tx("उपस्थित", "Present")}</label>
                    <input
                      id="diary-present"
                      className={`${INPUT} num`}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={draft.presentCount}
                      onChange={(e) => {
                        const pres = Math.max(0, Number(e.target.value) || 0);
                        const tot = Math.max(draft.totalStudents, pres + draft.absentCount);
                        onChange({ presentCount: pres, totalStudents: tot });
                      }}
                    />
                  </div>
                  <div>
                    <label className={LABEL} htmlFor="diary-absent">{tx("अनुपस्थित", "Absent")}</label>
                    <input
                      id="diary-absent"
                      className={`${INPUT} num`}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={draft.absentCount}
                      onChange={(e) => {
                        const abs = Math.max(0, Number(e.target.value) || 0);
                        const tot = Math.max(draft.totalStudents, draft.presentCount + abs);
                        onChange({ absentCount: abs, totalStudents: tot });
                      }}
                    />
                  </div>
                  <div>
                    <label className={LABEL} htmlFor="diary-total">{tx("कुल", "Total")}</label>
                    <input
                      id="diary-total"
                      className={`${INPUT} num`}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={draft.totalStudents}
                      onChange={(e) => onChange({ totalStudents: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>
              )}
            </div>

            {draft.attendanceTaken ? (
              <div className="space-y-2.5">
                {rosterLoading && <div className="skeleton h-10 w-full" />}
                {!rosterLoading && roster.length === 0 && (
                  <p className="text-xs text-slate-500">{tx("यो सेक्सनमा विद्यार्थी छैनन्।", "No students in this section.")}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {roster.map((st) => {
                    const absent = attendance[st.id] === false;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        aria-pressed={absent}
                        title={`${st.name} (${st.code})`}
                        onClick={() => onAttendance({ ...attendance, [st.id]: absent ? true : false })}
                        className={`min-h-[34px] max-w-full truncate rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                          absent
                            ? "border-rose-600 bg-rose-600 text-white"
                            : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                        }`}
                      >
                        <span className="num font-bold">{st.roll || "—"}</span> · {st.name}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700 num dark:text-slate-300">
                    <span>{tx("कुल", "Total")}: {draft.totalStudents}</span>
                    <span className="text-emerald-700 dark:text-emerald-400">{tx("उपस्थित", "Present")}: {draft.presentCount}</span>
                    <span className="text-rose-700 dark:text-rose-400">{tx("अनुपस्थित", "Absent")}: {draft.absentCount}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, boolean> = {};
                        for (const st of roster) next[st.id] = true;
                        onAttendance(next);
                      }}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      {tx("सबै उपस्थित", "All present")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next: Record<string, boolean> = {};
                        for (const st of roster) next[st.id] = false;
                        onAttendance(next);
                      }}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      {tx("सबै अनुपस्थित", "All absent")}
                    </button>
                    <button
                      type="button"
                      disabled={!draft.classSubjectId}
                      onClick={() => setQrOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      {tx("२-मिनेट QR", "2-Min QR")}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx("व्यक्तिगत हाजिरी नलिँदा विद्यार्थी रेकर्डमा जाँदैन, तर हातले भरेको उपस्थित संख्या शिक्षकको मासिक प्रतिवेदनमा देखिन्छ।", "Without individual attendance, student records are not affected, while manual present count appears in the monthly teacher report.")}
              </p>
            )}
            <FieldError code={errors.presentCount} />
          </div>
        )}

        {/* Row 5: Collapsible Methods, Class Work, Feedback & Evaluation */}
        {classHeld && (
          <section className="rounded-xl border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className="flex min-h-[40px] w-full items-center justify-between px-3.5 text-left text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              <span>{tx("शिक्षण विधि, कक्षाकार्य (Class Work) र मूल्याङ्कन", "Methods, Class Work & Evaluation")}</span>
              {moreOpen ? <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" /> : <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />}
            </button>
            {moreOpen && (
              <div className="grid grid-cols-1 gap-3 border-t border-slate-200 p-3.5 sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <label className={LABEL} htmlFor="diary-methods">{tx("शिक्षण विधि", "Teaching methods")}</label>
                  <textarea id="diary-methods" className={`${INPUT} min-h-[60px]`} value={draft.methods} onChange={(e) => onChange({ methods: e.target.value })} />
                </div>
                <div>
                  <label className={LABEL} htmlFor="diary-sact">{tx("कक्षाकार्य (Class Work)", "Class Work")}</label>
                  <textarea id="diary-sact" className={`${INPUT} min-h-[60px]`} value={draft.studentActivities} onChange={(e) => onChange({ studentActivities: e.target.value })} />
                </div>
                <div>
                  <label className={LABEL} htmlFor="diary-fb">{tx("विद्यार्थी पृष्ठपोषण", "Students' feedback")}</label>
                  <textarea id="diary-fb" className={`${INPUT} min-h-[60px]`} value={draft.studentFeedback} onChange={(e) => onChange({ studentFeedback: e.target.value })} />
                </div>
                <div>
                  <label className={LABEL} htmlFor="diary-eval">{tx("गरिएको मूल्याङ्कन", "Evaluation done")}</label>
                  <textarea id="diary-eval" className={`${INPUT} min-h-[60px]`} value={draft.evaluationDone} onChange={(e) => onChange({ evaluationDone: e.target.value })} />
                </div>
              </div>
            )}
          </section>
        )}

        {/* Row 6: Only Special Remark (Upper duplicate Remarks removed) */}
        <div>
          <label className={LABEL} htmlFor="diary-special">{tx("विशेष कैफियत (Special Remark)", "Special Remark")}</label>
          <textarea
            id="diary-special"
            className={`${INPUT} min-h-[58px]`}
            value={draft.specialRemark}
            onChange={(e) => onChange({ specialRemark: e.target.value })}
            placeholder={tx("आवश्यक परे विशेष टिप्पणी लेख्नुहोस्...", "Optional special remark...")}
          />
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4 rounded accent-indigo-600"
              checked={draft.specialInMonthly}
              onChange={(e) => onChange({ specialInMonthly: e.target.checked })}
            />
            {tx("मासिक प्रतिवेदनको Remarks मा देखाउनुहोस्", "Include in monthly report remarks")}
          </label>
        </div>

        {errorText && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            {errorText}
          </p>
        )}
      </div>

      {/* Sticky Save / Cancel Footer */}
      <div className="sticky bottom-16 z-20 flex flex-col-reverse gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:flex-row sm:items-center sm:justify-end sm:px-5 lg:bottom-0 dark:border-slate-800 dark:bg-slate-900/95">
        <button type="button" onClick={onCancel} disabled={busy} className="btn-ghost w-full sm:w-auto">
          <X className="h-4 w-4" aria-hidden="true" />
          {tx("रद्द", "Cancel")}
        </button>
        <button type="submit" disabled={busy || options.length === 0} className="btn w-full sm:w-auto">
          <Save className="h-4 w-4" aria-hidden="true" />
          {busy ? tx("सेभ हुँदैछ…", "Saving…") : editing ? tx("अपडेट गर्नुहोस्", "Update") : tx("सेभ गर्नुहोस्", "Save")}
        </button>
      </div>
    
      <QrAttendanceModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        classSubjectId={draft.classSubjectId}
        classSubjectLabel={(() => {
          const opt = options.find((o) => o.id === draft.classSubjectId);
          return opt ? `${pick(opt.classNameNe, opt.classNameEn)} · ${pick(opt.subjectNameNe, opt.subjectNameEn)}` : tx("कक्षा", "Class");
        })()}
        sectionId={wholeClass ? null : draft.sectionId}
        entryDate={bsIso || new Date().toISOString().slice(0, 10)}
        rosterCount={roster.length}
        onApplyScans={(presentIds) => {
          const presentSet = new Set(presentIds);
          const next: Record<string, boolean> = {};
          for (const st of roster) {
            next[st.id] = presentSet.has(st.id);
          }
          onAttendance(next);
          if (!draft.attendanceTaken) onAttendanceTaken(true);
        }}
      />
</form>
  );
}
