import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { BookOpen, CheckSquare, Save, Search, Square } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { useT } from "../../lib/i18n";
import type { ClassLite, StudentRow, YearLite } from "./studentTypes";

interface Props {
  years: YearLite[];
  classes: ClassLite[];
  students: StudentRow[];
  canEdit: boolean;
}

interface OptionalCsOpt {
  id: string;
  class_id: string;
  label: string;
  code: string;
  isOptional: boolean;
}

/**
 * Assign Optional Subject (v42):
 * 1. Choose Academic Year + Class + Optional Subject
 * 2. View full student list of that class with a checkbox beside each student
 * 3. Save assignments in bulk without editing student personal details.
 */
export default function StudentSubjectAssignPanel({ years, classes, students, canEdit }: Props) {
  const { tx, pick } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);

  const defaultYearId = years.find((y) => y.is_active)?.id ?? years[0]?.id ?? "";
  const [yearId, setYearId] = useState(defaultYearId);
  const [classId, setClassId] = useState("");
  const [selectedCsId, setSelectedCsId] = useState("");
  const [search, setSearch] = useState("");
  const [csOptions, setCsOptions] = useState<OptionalCsOpt[]>([]);
  const [assignedIds, setAssignedIds] = useState<Set<string>>(new Set());
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!yearId && defaultYearId) setYearId(defaultYearId);
  }, [yearId, defaultYearId]);

  const yearClasses = useMemo(
    () => classes.filter((c) => !yearId || c.academic_year_id === yearId),
    [classes, yearId],
  );

  useEffect(() => {
    if (classId && yearClasses.some((c) => c.id === classId)) return;
    setClassId(yearClasses[0]?.id ?? "");
    setSelectedCsId("");
  }, [yearClasses, classId]);

  const loadSubjects = useCallback(async () => {
    if (!orgId || !classId) {
      setCsOptions([]);
      return;
    }
    setLoading(true);
    try {
      type RawCs = {
        id: string;
        class_id: string;
        is_optional?: boolean | null;
        subjects:
          | { code: string | null; name: string; name_en: string | null; is_optional?: boolean | null }
          | { code: string | null; name: string; name_en: string | null; is_optional?: boolean | null }[]
          | null;
      };
      const extRes = await supabase
        .from("class_subjects")
        .select("id,class_id,is_optional,subjects(code,name,name_en,is_optional)")
        .eq("org_id", orgId)
        .eq("class_id", classId)
        .is("archived_at", null);

      let rows: RawCs[] = [];
      if (extRes.error) {
        const fbRes = await supabase
          .from("class_subjects")
          .select("id,class_id,subjects(code,name,name_en)")
          .eq("org_id", orgId)
          .eq("class_id", classId)
          .is("archived_at", null);
        rows = asRows<RawCs>(fbRes.data);
      } else {
        rows = asRows<RawCs>(extRes.data);
      }

      const opts: OptionalCsOpt[] = rows
        .map((r) => {
          const sub = Array.isArray(r.subjects) ? r.subjects[0] : r.subjects;
          const name = sub ? pick(sub.name, sub.name_en) : "Subject";
          const code = (sub?.code ?? "").trim();
          const isOpt = Boolean(r.is_optional) || Boolean(sub?.is_optional);
          return {
            id: r.id,
            class_id: r.class_id,
            label: code ? `${code} — ${name}` : name,
            code,
            isOptional: isOpt,
          };
        })
        .sort((a, b) => a.label.localeCompare(b.label));

      const onlyOptional = opts.filter((o) => o.isOptional);
      setCsOptions(onlyOptional);
      setSelectedCsId((prev) => (onlyOptional.some((o) => o.id === prev) ? prev : onlyOptional[0]?.id ?? ""));
    } finally {
      setLoading(false);
    }
  }, [orgId, classId, pick]);

  useEffect(() => {
    void loadSubjects();
  }, [loadSubjects]);

  const loadAssignments = useCallback(async () => {
    if (!orgId || !selectedCsId) {
      setAssignedIds(new Set());
      setCheckedIds(new Set());
      return;
    }
    const res = await supabase
      .from("student_subjects")
      .select("student_id")
      .eq("org_id", orgId)
      .eq("class_subject_id", selectedCsId);
    const ids = new Set(asRows<{ student_id: string }>(res.data).map((r) => r.student_id));
    setAssignedIds(ids);
    setCheckedIds(new Set(ids));
  }, [orgId, selectedCsId]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  const classStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.active && s.classId === classId)
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q))
      .sort((a, b) => (Number(a.roll) || 9999) - (Number(b.roll) || 9999) || a.name.localeCompare(b.name));
  }, [students, classId, search]);

  const toggleOne = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      classStudents.forEach((s) => next.add(s.id));
      return next;
    });
  };

  const clearAllVisible = () => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      classStudents.forEach((s) => next.delete(s.id));
      return next;
    });
  };

  const saveAssignments = async () => {
    if (!orgId || !selectedCsId) {
      toast.error(tx("पहिले वैकल्पिक विषय छान्नुहोस्।", "Select an optional subject first."));
      return;
    }
    setBusy(true);
    try {
      const toAdd = Array.from(checkedIds).filter((id) => !assignedIds.has(id));
      const toRemove = Array.from(assignedIds).filter((id) => !checkedIds.has(id));

      if (toAdd.length > 0) {
        const payload = toAdd.map((student_id) => ({
          org_id: orgId,
          student_id,
          class_subject_id: selectedCsId,
          academic_year_id: yearId || null,
          is_major: true,
        }));
        const ins = await supabase.from("student_subjects").upsert(payload, { onConflict: "student_id,class_subject_id" });
        if (ins.error) throw new Error(ins.error.message);
      }

      if (toRemove.length > 0) {
        const del = await supabase
          .from("student_subjects")
          .delete()
          .eq("org_id", orgId)
          .eq("class_subject_id", selectedCsId)
          .in("student_id", toRemove);
        if (del.error) throw new Error(del.error.message);
      }

      toast.success(tx(`वैकल्पिक विषय सेभ भयो · थप: ${toAdd.length}, हटाइएको: ${toRemove.length}`, `Optional subject saved · Added: ${toAdd.length}, Removed: ${toRemove.length}`));
      await loadAssignments();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save optional subject assignments");
    } finally {
      setBusy(false);
    }
  };

  const assignedCount = classStudents.filter((s) => checkedIds.has(s.id)).length;

  return (
    <div className="space-y-4">
      {/* Step 1: Year, Class, Optional Subject selector */}
      <div className="card space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शैक्षिक वर्ष", "Academic Year")}</label>
            <select className="field h-9 text-sm" value={yearId} onChange={(e) => setYearId(e.target.value)}>
              {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("कक्षा / कार्यक्रम", "Class / Program")}</label>
            <select className="field h-9 text-sm" value={classId} onChange={(e) => setClassId(e.target.value)}>
              {yearClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("वैकल्पिक विषय छान्नुहोस्", "Optional Subject")}</label>
            <select className="field h-9 text-sm" value={selectedCsId} onChange={(e) => setSelectedCsId(e.target.value)} disabled={csOptions.length === 0}>
              {csOptions.length === 0 ? (
                <option value="">{tx("कुनै वैकल्पिक विषय सेट गरिएको छैन", "No optional subjects configured")}</option>
              ) : (
                csOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)
              )}
            </select>
          </div>
        </div>

        {!loading && csOptions.length === 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <BookOpen className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {tx("यो कक्षामा कुनै विषय वैकल्पिक (Optional) भनेर चिन्ह लगाइएको छैन। पहिला सेटअप › विषय मेनुमा गई विषय सम्पादन गरेर 'वैकल्पिक विषय हो?' चेक गर्नुहोस्।", "No subjects in this class are marked as Optional yet. Go to Setup › Subjects, edit a subject, and check 'Is Optional Subject?'.")}
            </span>
          </div>
        )}
      </div>

      {/* Step 2: Student list with checkboxes */}
      {selectedCsId && (
        <div className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[200px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                className="field h-9 pl-9 text-sm"
                placeholder={tx("नाम, कोड वा रोल नं खोज्नुहोस्...", "Search by name, code or roll...")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-neutral num">{tx(`${assignedCount} / ${classStudents.length} छानिएका`, `${assignedCount} / ${classStudents.length} selected`)}</span>
              {canEdit && (
                <>
                  <button type="button" onClick={selectAllVisible} className="btn-ghost btn-sm">
                    <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("सबै छान्ने", "Select All")}
                  </button>
                  <button type="button" onClick={clearAllVisible} className="btn-ghost btn-sm">
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("हटाउने", "Clear")}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="tbl-wrap max-h-[55vh] overflow-y-auto">
            <table className="tbl">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="w-10 text-center">{tx("चेक", "Pick")}</th>
                  <th className="w-12">#</th>
                  <th>{tx("विद्यार्थीको नाम", "Student Name")}</th>
                  <th>{tx("कोड", "Code")}</th>
                  <th>{tx("रोल नं.", "Roll")}</th>
                  <th>{tx("सेक्सन", "Section")}</th>
                  <th>{tx("स्थिति", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {classStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                      {tx("यो कक्षामा विद्यार्थी भेटिएन।", "No students found in this class.")}
                    </td>
                  </tr>
                ) : (
                  classStudents.map((st, idx) => {
                    const checked = checkedIds.has(st.id);
                    const wasAssigned = assignedIds.has(st.id);
                    return (
                      <tr key={st.id} onClick={() => canEdit && toggleOne(st.id)} className={canEdit ? "cursor-pointer" : ""}>
                        <td className="text-center" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            disabled={!canEdit}
                            checked={checked}
                            onChange={() => toggleOne(st.id)}
                            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                            aria-label={st.name}
                          />
                        </td>
                        <td className="num text-slate-500">{idx + 1}</td>
                        <td className="font-semibold text-slate-900 dark:text-slate-100">{st.name}</td>
                        <td className="num text-slate-600">{st.code}</td>
                        <td className="num text-slate-600">{st.roll || "—"}</td>
                        <td className="text-slate-600">{st.sectionLabel || "—"}</td>
                        <td>
                          {checked ? (
                            <span className="badge badge-success">{wasAssigned ? tx("पहिले नै छ", "Assigned") : tx("थप्ने", "To Add")}</span>
                          ) : wasAssigned ? (
                            <span className="badge badge-danger">{tx("हटाइने", "To Remove")}</span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {canEdit && (
            <div className="flex items-center justify-end border-t border-slate-200 pt-3 dark:border-slate-700">
              <button type="button" onClick={() => void saveAssignments()} disabled={busy} className="btn btn-sm">
                <Save className="h-4 w-4" aria-hidden="true" />
                {busy ? tx("सेभ हुँदैछ...", "Saving...") : tx("वैकल्पिक विषय असाइन सेभ गर्नुहोस्", "Save Optional Subject Assignments")}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
