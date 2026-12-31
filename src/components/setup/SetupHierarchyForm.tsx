import type { FormEvent } from "react";
import { Save } from "lucide-react";
import { useT } from "../../lib/i18n";
import type { SetupHierarchyResult } from "../../hooks/useSetupHierarchy";
import type { ListState } from "../../hooks/useCampusData";

export interface SetupHierarchyFormProps {
  model: SetupHierarchyResult;
  onSuccess?: () => void;
  onCancel?: () => void;
}

function statusHint<T>(list: ListState<T>, emptyText: string, tx: (ne: string, en: string) => string): string | null {
  if (list.status === "loading") return tx("लोड हुँदैछ…", "Loading…");
  if (list.status === "error") return list.errorMessage ?? tx("लोड हुन सकेन", "Failed to load");
  if (list.status === "ready" && list.items.length === 0) return emptyText;
  return null;
}

export default function SetupHierarchyForm({ model, onSuccess, onCancel }: SetupHierarchyFormProps) {
  const { tx, pick } = useT();
  const { values, departments, programs, classes, sections, subjects, teachers } = model;

  const hasDept = values.departmentId !== "";
  const hasProgram = values.programId !== "";
  const hasClass = values.classId !== "";
  const creatingNew = values.newSubjectNameEn.trim().length > 0 || values.newSubjectNameNe.trim().length > 0;
  const canSubmit =
    !model.submitting &&
    !!model.orgId &&
    hasDept &&
    hasClass &&
    (creatingNew || values.subjectId !== "");

  const thNum = Number(values.theoryFullMarks) || 0;
  const prNum = Number(values.practicalFullMarks) || 0;
  const totalFm = thNum + prNum;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const ok = await model.submit();
    if (ok && onSuccess) onSuccess();
  };

  const label = "mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300";
  const hint = "mt-1 text-[11px] text-slate-500 dark:text-slate-400";

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {/* १. विभाग, कार्यक्रम, कक्षा, सेक्सन */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40 sm:grid-cols-2">
        <div>
          <label className={label}>{tx("विभाग *", "Department *")}</label>
          <select
            className="field text-sm"
            value={values.departmentId}
            disabled={departments.status === "loading"}
            onChange={(e) => model.setDepartment(e.target.value)}
          >
            <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
            {departments.items.map((d) => (
              <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>
            ))}
          </select>
          {statusHint(departments, tx("कुनै विभाग छैन", "No departments"), tx) && (
            <p className={hint}>{statusHint(departments, tx("कुनै विभाग छैन", "No departments"), tx)}</p>
          )}
        </div>

        <div>
          <label className={label}>{tx("कार्यक्रम *", "Program *")}</label>
          <select
            className="field text-sm"
            value={values.programId}
            disabled={programs.status === "loading"}
            onChange={(e) => model.setProgram(e.target.value)}
          >
            <option value="">{tx("कार्यक्रम छान्नुहोस्…", "Select program…")}</option>
            {programs.items.map((p) => (
              <option key={p.id} value={p.id}>
                {pick(p.name, p.name_en)}{p.full_name ? ` — ${p.full_name}` : ""}
              </option>
            ))}
          </select>
          {hasDept && statusHint(programs, tx("यस विभागमा कार्यक्रम छैन", "No programs in this department"), tx) && (
            <p className={hint}>{statusHint(programs, tx("यस विभागमा कार्यक्रम छैन", "No programs in this department"), tx)}</p>
          )}
        </div>

        <div>
          <label className={label}>{tx("कक्षा / वर्ष / सेमेस्टर *", "Class / Year / Semester *")}</label>
          <select
            className="field text-sm"
            value={values.classId}
            disabled={classes.status === "loading" || !model.academicYearId}
            onChange={(e) => model.setClass(e.target.value)}
          >
            <option value="">{tx("कक्षा छान्नुहोस्…", "Select class…")}</option>
            {classes.items.map((c) => (
              <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>
            ))}
          </select>
          {!model.academicYearId && (
            <p className={hint}>{tx("सक्रिय शैक्षिक वर्ष छैन", "No active academic year")}</p>
          )}
          {model.academicYearId && statusHint(classes, hasProgram ? tx("यस कार्यक्रममा कक्षा छैन", "No classes in this program") : tx("कुनै कक्षा छैन", "No classes available"), tx) && (
            <p className={hint}>{statusHint(classes, hasProgram ? tx("यस कार्यक्रममा कक्षा छैन", "No classes in this program") : tx("कुनै कक्षा छैन", "No classes available"), tx)}</p>
          )}
        </div>

        <div>
          <label className={label}>{tx("सेक्सन (वैकल्पिक)", "Section (optional)")}</label>
          <select
            className="field text-sm"
            value={values.sectionId}
            disabled={!hasClass || sections.status === "loading"}
            onChange={(e) => model.setSection(e.target.value)}
          >
            <option value="">{tx("सबै / वैकल्पिक", "All / optional")}</option>
            {sections.items.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          {hasClass && statusHint(sections, tx("यस कक्षामा सेक्सन छैन (वैकल्पिक)", "No sections in this class (optional)"), tx) && (
            <p className={hint}>{statusHint(sections, tx("यस कक्षामा सेक्सन छैन (वैकल्पिक)", "No sections in this class (optional)"), tx)}</p>
          )}
        </div>
      </div>

      {/* २. विषय छनोट (कक्षा अनुसार फिल्टर) वा नयाँ विषय (अंग्रेजी डिफल्ट, नेपाली वैकल्पिक) */}
      <div className="grid gap-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20 sm:grid-cols-2">
        <div>
          <label className={label}>
            {hasClass
              ? tx("यस कक्षाका मौजुदा विषय", "Existing subjects in this class")
              : tx("यस विभागका मौजुदा विषय", "Existing subjects in this department")}
          </label>
          <select
            className="field text-sm"
            value={values.subjectId}
            disabled={!hasDept || creatingNew || subjects.status === "loading"}
            onChange={(e) => model.setSubject(e.target.value)}
          >
            <option value="">
              {!hasDept
                ? tx("पहिले विभाग वा कक्षा छान्नुहोस्…", "Select department or class first…")
                : tx("छान्नुहोस्…", "Select…")}
            </option>
            {subjects.items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name_en || s.name}{s.code ? ` (${s.code})` : ""}
              </option>
            ))}
          </select>
          {hasDept && statusHint(subjects, hasClass ? tx("यस कक्षामा पहिले दर्ता भएका विषय छैनन् — दायाँतिर नयाँ थप्नुहोस्।", "No existing subjects in this class yet — add a new one on the right.") : tx("यस विभागमा पहिले दर्ता भएका विषय छैनन् — कक्षा छानेर दायाँतिर नयाँ थप्नुहोस्।", "No existing subjects in this department yet — select a class and add a new one on the right."), tx) && (
            <p className={hint}>{statusHint(subjects, hasClass ? tx("यस कक्षामा पहिले दर्ता भएका विषय छैनन् — दायाँतिर नयाँ थप्नुहोस्।", "No existing subjects in this class yet — add a new one on the right.") : tx("यस विभागमा पहिले दर्ता भएका विषय छैनन् — कक्षा छानेर दायाँतिर नयाँ थप्नुहोस्।", "No existing subjects in this department yet — select a class and add a new one on the right."), tx)}</p>
          )}
        </div>

        <div className="space-y-2">
          <div>
            <label className={label}>{tx("नयाँ विषयको नाम (English — डिफल्ट)", "New subject name (English — default)")}</label>
            <input
              className="field text-sm"
              disabled={!hasClass}
              placeholder="e.g. Financial Accounting"
              value={values.newSubjectNameEn}
              onChange={(e) => model.setField("newSubjectNameEn", e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="field text-xs"
              disabled={!hasClass}
              placeholder={tx("नेपाली नाम (वैकल्पिक)", "Nepali name (optional)")}
              value={values.newSubjectNameNe}
              onChange={(e) => model.setField("newSubjectNameNe", e.target.value)}
            />
            <input
              className="field text-xs"
              disabled={!hasClass}
              placeholder={tx("कोड नं. (वैकल्पिक)", "Code (optional)")}
              value={values.newSubjectCode}
              onChange={(e) => model.setField("newSubjectCode", e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* ३. पूर्णाङ्क (Theory / Practical — वैकल्पिक), शिक्षक र कुल LH */}
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/40 sm:grid-cols-2">
        <div>
          <label className={label}>{tx("शिक्षक (वैकल्पिक)", "Teacher (optional)")}</label>
          <select
            className="field text-sm"
            value={values.teacherId}
            disabled={!hasDept || teachers.status === "loading"}
            onChange={(e) => model.setField("teacherId", e.target.value)}
          >
            <option value="">{tx("पछि तोक्नुहोस्", "Assign later")}</option>
            {teachers.items.map((t) => (
              <option key={t.user_id} value={t.user_id}>{t.full_name}{t.isAdmin ? " (Admin)" : ""}</option>
            ))}
          </select>
        </div>

        <div>
          <label className={label}>{tx("कुल LH", "Total LH")}</label>
          <input
            className="field text-sm"
            type="number"
            min={0}
            disabled={!hasClass}
            value={values.totalLh}
            onChange={(e) => model.setField("totalLh", Number(e.target.value))}
          />
        </div>

        <div>
          <label className={label}>{tx("सैद्धान्तिक पूर्णाङ्क (Theory — वैकल्पिक)", "Theory Full Marks (optional)")}</label>
          <input
            className="field text-sm"
            type="number"
            min={0}
            max={500}
            disabled={!hasClass}
            placeholder="e.g. 60 / 80 / 100"
            value={values.theoryFullMarks}
            onChange={(e) => model.setField("theoryFullMarks", e.target.value)}
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className={label}>{tx("प्रयोगात्मक पूर्णाङ्क (Practical — वैकल्पिक)", "Practical Full Marks (optional)")}</label>
            {totalFm > 0 && (
              <span className="mb-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {tx(`जम्मा: ${totalFm}`, `Total: ${totalFm}`)}
              </span>
            )}
          </div>
          <input
            className="field text-sm"
            type="number"
            min={0}
            max={500}
            disabled={!hasClass}
            placeholder="e.g. 40 / 20 / 0"
            value={values.practicalFullMarks}
            onChange={(e) => model.setField("practicalFullMarks", e.target.value)}
          />
        </div>
      </div>

      {/* Footer Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
        {!canSubmit && !model.submitting ? (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {tx("विभाग, कक्षा र विषय छनोट गर्नुहोस्", "Select department, class and subject")}
          </span>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-2">
          {onCancel && (
            <button type="button" className="btn-ghost text-xs" onClick={onCancel}>
              {tx("रद्द गर्नुहोस्", "Cancel")}
            </button>
          )}
          <button type="submit" className="btn text-xs" disabled={!canSubmit}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {model.submitting ? tx("सेभ हुँदैछ…", "Saving…") : tx("विषय सुरक्षित गर्नुहोस्", "Save subject")}
          </button>
        </div>
      </div>
    </form>
  );
}
