import type { FormEvent, ReactNode } from "react";
import { useState } from "react";
import { useT } from "../../lib/i18n";
import { bsToAdIso } from "../../lib/dates";
import { bsFromIso, isValidBs, CLASS_ACTIVITIES, MAX_LH, type DiaryDraft, type MyClassSubject } from "../../hooks/useDiary";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";

/** डायरी फारम (UI_RULES.md §5): खण्ड, touch-friendly inputs, Indigo submit */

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

const INPUT = "field text-base md:text-sm";
const LABEL = "mb-1.5 block text-sm font-medium text-slate-700";

/** फारमको एक खण्ड: शीर्षक + सामग्री */
function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="card-title">{title}</h3>
        {hint && <p className="helper mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export default function DiaryEntryForm({ options, draft, onChange, onSubmit, onCancel, busy, editing, errorText, errors = {}, sections, roster, attendance, onAttendance, onSection, wholeClass, onWholeClass, onAttendanceTaken, rosterLoading }: DiaryEntryFormProps) {
  const { tx, pick } = useT();
  const [moreOpen, setMoreOpen] = useState(false);

  // BsDateInput: AD ISO मा मान; draft.bs (BS parts) बाट रूपान्तरण
  const bsIso = isValidBs(draft.bs) ? bsToAdIso(draft.bs.year, draft.bs.month, draft.bs.day) : "";
  const setDateIso = (iso: string) => {
    if (!iso) return;
    onChange({ bs: bsFromIso(iso) });
  };

  const toggleActivity = (code: string) =>
    onChange({ activities: draft.activities.includes(code) ? draft.activities.filter((c) => c !== code) : [...draft.activities, code] });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form onSubmit={submit} className="card space-y-8 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">{editing ? tx("डायरी सम्पादन", "Edit entry") : tx("नयाँ दैनिक डायरी", "New daily entry")}</h2>
      </div>

      {/* १. कक्षा र मिति */}
      <Section title={tx("कक्षा र मिति", "Class & date")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={LABEL} htmlFor="diary-class">{tx("कक्षा र विषय *", "Class & subject *")}</label>
            <select id="diary-class" className={INPUT} required value={draft.classSubjectId} onChange={(e) => onChange({ classSubjectId: e.target.value })}>
              <option value="">{tx("कक्षा छान्नुहोस्", "Select class")}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>{pick(o.classNameNe, o.classNameEn)} · {pick(o.subjectNameNe, o.subjectNameEn)}</option>
              ))}
            </select>
            <FieldError code={errors.classSubjectId} />
            {options.length === 0 && <p className="helper mt-1.5">{tx("तपाईंलाई कुनै कक्षा-विषय तोकिएको छैन।", "No class-subjects are assigned to you.")}</p>}
          </div>
          <BsDateInput label={tx("मिति (BS) *", "Date (BS) *")} value={bsIso} onChange={setDateIso} />
          <div>
            <label className={LABEL} htmlFor="diary-lh">{tx("पढाएका घण्टा (LH) *", "Lecture hours (LH) *")}</label>
            <input id="diary-lh" className={INPUT} type="number" min={0.5} max={MAX_LH} step={0.5} required value={draft.lh} onChange={(e) => onChange({ lh: Number(e.target.value) })} />
            <FieldError code={errors.lh} />
          </div>
        </div>
      </Section>

      {/* २. पाठ विवरण */}
      <Section title={tx("पाठ विवरण", "Lesson details")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="diary-unit">{tx("एकाइ", "Unit")}</label>
            <input id="diary-unit" className={INPUT} placeholder={tx("जस्तै: Unit 2", "e.g. Unit 2")} value={draft.unit} onChange={(e) => onChange({ unit: e.target.value })} />
          </div>
          <div>
            <label className={LABEL} htmlFor="diary-topic">{tx("पढाएको शीर्षक *", "Topic taught *")}</label>
            <input id="diary-topic" className={INPUT} required value={draft.topic} onChange={(e) => onChange({ topic: e.target.value })} />
            <FieldError code={errors.topic} />
          </div>
        </div>
        <div>
          <p className={LABEL}>{tx("कक्षा क्रियाकलाप (मासिक प्रतिवेदनका लागि)", "Class activities (for monthly report)")}</p>
          <div className="flex flex-wrap gap-2">
            {CLASS_ACTIVITIES.map((a) => {
              const on = draft.activities.includes(a.code);
              return (
                <button
                  key={a.code}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleActivity(a.code)}
                  className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
                >
                  {a.code} · {tx(a.ne, a.en)}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* ३. सेक्सन र उपस्थिति (हाजिरी) */}
      <Section title={tx("सेक्सन र उपस्थिति", "Section & attendance")} hint={tx("हाजिरी लिनुभयो भने कुल, उपस्थित र अनुपस्थित स्वतः भरिन्छ।", "If you take attendance, totals fill automatically.")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="diary-section">{tx("सेक्सन", "Section")}</label>
            <select id="diary-section" className={INPUT} disabled={wholeClass} value={draft.sectionId ?? ""} onChange={(e) => onSection(e.target.value || null)}>
              <option value="">{tx("सेक्सन छान्नुहोस्", "Select section")}</option>
              {sections.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </div>
          <div className="flex items-end">
            <button type="button" aria-pressed={wholeClass} onClick={() => onWholeClass(!wholeClass)}
              className={`min-h-[44px] w-full rounded-lg border px-3 text-sm font-medium md:min-h-[40px] ${wholeClass ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
              {wholeClass ? tx("पूरै कक्षा (सबै सेक्सन) ✓", "Whole class (all sections) ✓") : tx("पूरै कक्षा देखाउनुहोस्", "Show whole class")}
            </button>
          </div>
        </div>

        <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-slate-800">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand-ring" checked={draft.attendanceTaken} onChange={(e) => onAttendanceTaken(e.target.checked)} />
          {tx("विद्यार्थी हाजिरी लिनु", "Take student attendance")}
        </label>

        {draft.attendanceTaken ? (
          <div className="space-y-3">
            {rosterLoading && <div className="skeleton h-10 w-full" />}
            {!rosterLoading && roster.length === 0 && <p className="helper">{tx("यो सेक्सनमा विद्यार्थी छैनन्।", "No students in this section.")}</p>}
            <div className="flex flex-wrap gap-2">
              {roster.map((st) => {
                const absent = attendance[st.id] === false;
                return (
                  <button key={st.id} type="button" aria-pressed={absent} title={`${st.name} (${st.code})`}
                    onClick={() => onAttendance({ ...attendance, [st.id]: absent ? true : false })}
                    className={`min-h-[40px] max-w-full truncate rounded-full border px-3 py-1.5 text-sm transition-colors ${absent ? "border-rose-600 bg-rose-600 text-white" : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"}`}>
                    <span className="num font-semibold">{st.roll || "—"}</span> · {st.name}
                  </button>
                );
              })}
            </div>
            <p className="helper">{tx(`अनुपस्थित: ${Object.values(attendance).filter((v) => v === false).length} · थिचेर अनुपस्थित/उपस्थित बदल्नुहोस्`, `Absent: ${Object.values(attendance).filter((v) => v === false).length} · tap to toggle absent/present`)}</p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div><label className={LABEL}>{tx("कुल विद्यार्थी", "Total")}</label><input className={INPUT} disabled value={draft.totalStudents} readOnly /></div>
              <div><label className={LABEL}>{tx("उपस्थित", "Present")}</label><input className={INPUT} disabled value={draft.presentCount} readOnly /></div>
              <div><label className={LABEL}>{tx("अनुपस्थित", "Absent")}</label><input className={INPUT} disabled value={draft.absentCount} readOnly /></div>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className={LABEL} htmlFor="diary-total">{tx("कुल विद्यार्थी", "Total students")}</label>
                <input id="diary-total" className={INPUT} type="number" min={0} inputMode="numeric" value={draft.totalStudents} onChange={(e) => onChange({ totalStudents: Number(e.target.value) })} />
              </div>
              <div>
                <label className={LABEL} htmlFor="diary-present">{tx("उपस्थित", "Present")}</label>
                <input id="diary-present" className={INPUT} type="number" min={0} inputMode="numeric" value={draft.presentCount} onChange={(e) => onChange({ presentCount: Number(e.target.value) })} />
                <FieldError code={errors.presentCount} />
              </div>
              <div>
                <label className={LABEL} htmlFor="diary-absent">{tx("अनुपस्थित", "Absent")}</label>
                <input id="diary-absent" className={INPUT} type="number" min={0} inputMode="numeric" value={draft.absentCount} onChange={(e) => onChange({ absentCount: Number(e.target.value) })} />
              </div>
            </div>
            <p className="helper">{tx("हाजिरी नलिँदा यी संख्या हातले भर्नुहोस्; विद्यार्थी रेकर्डमा जाँदैन।", "Without attendance, enter counts manually; students' records are not updated.")}</p>
          </>
        )}
      </Section>

      {/* ४. थप विवरण (collapsible) */}
      <section className="rounded-lg border border-slate-200 bg-slate-50/60">
        <button type="button" onClick={() => setMoreOpen((v) => !v)} aria-expanded={moreOpen} className="flex min-h-[44px] w-full items-center justify-between px-4 text-left">
          <span className="card-title">{tx("शिक्षण विधि, क्रियाकलाप र मूल्याङ्कन", "Methods, activities & evaluation")}</span>
          <span className="text-sm text-slate-500" aria-hidden="true">{moreOpen ? "−" : "+"}</span>
        </button>
        {moreOpen && (
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className={LABEL} htmlFor="diary-methods">{tx("प्रयोग गरिएको शिक्षण विधि", "Methods & methodology used")}</label>
              <textarea id="diary-methods" className={`${INPUT} min-h-20 leading-relaxed`} value={draft.methods} onChange={(e) => onChange({ methods: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="diary-sact">{tx("विद्यार्थी क्रियाकलाप", "Students' activities")}</label>
              <textarea id="diary-sact" className={`${INPUT} min-h-20 leading-relaxed`} value={draft.studentActivities} onChange={(e) => onChange({ studentActivities: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="diary-fb">{tx("विद्यार्थी पृष्ठपोषण", "Students' feedback")}</label>
              <textarea id="diary-fb" className={`${INPUT} min-h-20 leading-relaxed`} value={draft.studentFeedback} onChange={(e) => onChange({ studentFeedback: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className={LABEL} htmlFor="diary-eval">{tx("गरिएको मूल्याङ्कन", "Evaluation done")}</label>
              <textarea id="diary-eval" className={`${INPUT} min-h-20 leading-relaxed`} value={draft.evaluationDone} onChange={(e) => onChange({ evaluationDone: e.target.value })} />
            </div>
          </div>
        )}
      </section>

      {/* ५. कैफियत */}
      <Section title={tx("कैफियत", "Remarks")}>
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className={LABEL} htmlFor="diary-remarks">{tx("टिप्पणी", "Remarks")}</label>
            <textarea id="diary-remarks" className={`${INPUT} min-h-20 leading-relaxed`} value={draft.remarks} onChange={(e) => onChange({ remarks: e.target.value })} />
          </div>
          <div>
            <label className={LABEL} htmlFor="diary-special">{tx("विशेष कैफियत", "Special remark")}</label>
            <textarea id="diary-special" className={`${INPUT} min-h-20 leading-relaxed`} value={draft.specialRemark} onChange={(e) => onChange({ specialRemark: e.target.value })} />
            <label className="mt-2 flex min-h-[44px] items-center gap-2.5 text-sm text-slate-700">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand-ring" checked={draft.specialInMonthly} onChange={(e) => onChange({ specialInMonthly: e.target.checked })} />
              {tx("मासिक प्रतिवेदनको Remarks मा देखाउनुहोस्", "Include in monthly report remarks")}
            </label>
          </div>
        </div>
      </Section>

      {errorText && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{errorText}</p>}

      <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className="btn-ghost w-full sm:w-auto">{tx("रद्द", "Cancel")}</button>
        <button type="submit" disabled={busy || options.length === 0} className="btn w-full sm:w-auto">
          {busy ? tx("सेभ हुँदैछ…", "Saving…") : editing ? tx("अपडेट गर्नुहोस्", "Update") : tx("सेभ गर्नुहोस्", "Save entry")}
        </button>
      </div>
    </form>
  );
}
