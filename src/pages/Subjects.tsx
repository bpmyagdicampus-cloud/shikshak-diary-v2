import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Plus, Search, X, Save, Award, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import EmptyState from "../components/common/EmptyState";
import { useSetupHierarchy, type SetupHierarchyValues } from "../hooks/useSetupHierarchy";
import { useTeachers } from "../hooks/useCampusData";
import { usePersistedModal } from "../hooks/usePersistedModal";
import SetupHierarchyForm from "../components/setup/SetupHierarchyForm";
import ItemMenu, { ArchivedToggle, type ItemAction } from "../components/ItemMenu";

interface LinkRow {
  id: string;
  classId: string;
  className: string;
  classNameEn: string | null;
  subjectId: string;
  subjectName: string;
  subjectNameEn: string | null;
  subjectCode: string | null;
  departmentId: string;
  teacherId: string | null;
  teacherName: string;
  totalLh: number;
  theoryFullMarks: number | null;
  practicalFullMarks: number | null;
  isOptional: boolean;
  archived: boolean;
}

interface ClassLite {
  id: string;
  name: string;
  name_en: string | null;
  department_id: string;
}

interface ClassSubjectRaw {
  id: string;
  class_id: string;
  subject_id: string;
  teacher_user_id: string | null;
  total_lh: number;
  theory_full_marks?: number | null;
  practical_full_marks?: number | null;
  is_optional?: boolean | null;
  archived_at: string | null;
}

interface SubjectLite {
  id: string;
  name: string;
  name_en: string | null;
  code: string | null;
  department_id: string;
  theory_full_marks?: number | null;
  practical_full_marks?: number | null;
  is_optional?: boolean | null;
}

interface ProfileLite {
  id: string;
  full_name: string;
}

interface AddModalDraft {
  open: true;
  values: SetupHierarchyValues;
}

function asRows<T>(data: unknown): T[] {
  return ((data ?? []) as unknown) as T[];
}

export default function Subjects() {
  const { tx, pick } = useT();
  const { can, activeMemberships } = useAuth();
  const model = useSetupHierarchy();
  const { orgId, academicYearId } = model;

  const isDeptScoped = !can.campusAdmin && can.deptHead;
  const myDeptIds = useMemo(
    () =>
      activeMemberships
        .filter((m) => m.role === "department_head" && m.department_id)
        .map((m) => m.department_id as string),
    [activeMemberships]
  );

  const [links, setLinks] = useState<LinkRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");

  // Persisted Add modal (survives refresh / menu switches until Saved or Cancelled)
  const [addDraft, setAddDraft] = useState<AddModalDraft | null>(null);
  const restoredValuesRef = useRef(false);
  const isNewAdd = useCallback((d: AddModalDraft) => d.open === true, []);
  usePersistedModal<AddModalDraft>("setup_subject_new", addDraft, setAddDraft, isNewAdd);

  // When persisted draft is restored on mount, hydrate the form model once
  useEffect(() => {
    if (addDraft && !restoredValuesRef.current) {
      restoredValuesRef.current = true;
      model.hydrateValues(addDraft.values);
    }
    if (!addDraft) {
      restoredValuesRef.current = false;
    }
  }, [addDraft, model]);

  // Keep persisted draft synced with form values while Add modal is open
  useEffect(() => {
    if (!addDraft) return;
    setAddDraft((prev) => {
      if (!prev) return null;
      if (JSON.stringify(prev.values) === JSON.stringify(model.values)) return prev;
      return { open: true, values: model.values };
    });
  }, [model.values, addDraft]);

  // Edit / View modal state (double-click or ItemMenu)
  const [editRow, setEditRow] = useState<LinkRow | null>(null);
  const [editNameEn, setEditNameEn] = useState("");
  const [editNameNe, setEditNameNe] = useState("");
  const [editCode, setEditCode] = useState("");
  const [editTeacher, setEditTeacher] = useState("");
  const [editLh, setEditLh] = useState(0);
  const [editTheoryFm, setEditTheoryFm] = useState("");
  const [editPracticalFm, setEditPracticalFm] = useState("");
  const [editOptional, setEditOptional] = useState(false);
  const [saving, setSaving] = useState(false);

  const teachers = useTeachers(orgId, editRow?.departmentId ?? null);

  const loadLinks = useCallback(async (campusId: string, yearId: string): Promise<LinkRow[]> => {
    const classRes = await supabase
      .from("classes")
      .select("id,name,name_en,department_id")
      .eq("org_id", campusId)
      .eq("academic_year_id", yearId);
    if (classRes.error) throw new Error(classRes.error.message);
    const allClasses = asRows<ClassLite>(classRes.data);
    const classes = isDeptScoped
      ? allClasses.filter((c) => myDeptIds.includes(c.department_id))
      : allClasses;
    const classIds = classes.map((c) => c.id);
    if (!classIds.length) return [];

    // Try with v23 marks columns, gracefully fall back if SQL not run yet
    let raw: ClassSubjectRaw[] = [];
    const linkRes = await supabase
      .from("class_subjects")
      .select("id,class_id,subject_id,teacher_user_id,total_lh,theory_full_marks,practical_full_marks,is_optional,archived_at")
      .in("class_id", classIds);
    if (linkRes.error && /theory_full_marks|practical_full_marks|is_optional/i.test(linkRes.error.message)) {
      const fb = await supabase
        .from("class_subjects")
        .select("id,class_id,subject_id,teacher_user_id,total_lh,archived_at")
        .in("class_id", classIds);
      if (fb.error) throw new Error(fb.error.message);
      raw = asRows<ClassSubjectRaw>(fb.data);
    } else if (linkRes.error) {
      throw new Error(linkRes.error.message);
    } else {
      raw = asRows<ClassSubjectRaw>(linkRes.data);
    }
    if (!raw.length) return [];

    const subjectIds = [...new Set(raw.map((r) => r.subject_id))];
    const teacherIds = [...new Set(raw.map((r) => r.teacher_user_id).filter((x): x is string => !!x))];

    let subjList: SubjectLite[] = [];
    const subjRes = await supabase
      .from("subjects")
      .select("id,name,name_en,code,department_id,theory_full_marks,practical_full_marks,is_optional")
      .in("id", subjectIds);
    if (subjRes.error && /theory_full_marks|practical_full_marks|is_optional/i.test(subjRes.error.message)) {
      const fb = await supabase
        .from("subjects")
        .select("id,name,name_en,code,department_id")
        .in("id", subjectIds);
      if (fb.error) throw new Error(fb.error.message);
      subjList = asRows<SubjectLite>(fb.data);
    } else if (subjRes.error) {
      throw new Error(subjRes.error.message);
    } else {
      subjList = asRows<SubjectLite>(subjRes.data);
    }
    const subjects = new Map(subjList.map((s) => [s.id, s]));

    const teacherMap = new Map<string, string>();
    if (teacherIds.length) {
      const profRes = await supabase.from("profiles").select("id,full_name").in("id", teacherIds);
      if (profRes.error) throw new Error(profRes.error.message);
      asRows<ProfileLite>(profRes.data).forEach((p) => teacherMap.set(p.id, p.full_name));
    }

    const classMap = new Map(classes.map((c) => [c.id, c]));
    return raw
      .map((r) => {
        const subj = subjects.get(r.subject_id);
        return {
          id: r.id,
          classId: r.class_id,
          className: classMap.get(r.class_id)?.name ?? "—",
          classNameEn: classMap.get(r.class_id)?.name_en ?? null,
          subjectId: r.subject_id,
          subjectName: subj?.name ?? "—",
          subjectNameEn: subj?.name_en ?? null,
          subjectCode: subj?.code ?? null,
          departmentId: subj?.department_id || classMap.get(r.class_id)?.department_id || "",
          teacherId: r.teacher_user_id,
          teacherName: r.teacher_user_id ? teacherMap.get(r.teacher_user_id) ?? "—" : tx("पछि तोकिने", "Unassigned"),
          totalLh: r.total_lh,
          theoryFullMarks: r.theory_full_marks ?? subj?.theory_full_marks ?? null,
          practicalFullMarks: r.practical_full_marks ?? subj?.practical_full_marks ?? null,
          isOptional: Boolean(r.is_optional) || Boolean(subj?.is_optional),
          archived: r.archived_at !== null,
        };
      })
      .sort((a, b) => a.className.localeCompare(b.className) || (a.subjectNameEn || a.subjectName).localeCompare(b.subjectNameEn || b.subjectName));
  }, [tx, isDeptScoped, myDeptIds]);

  const refresh = useCallback(async () => {
    if (!orgId || !academicYearId) {
      setLinks([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      setLinks(await loadLinks(orgId, academicYearId));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [orgId, academicYearId, loadLinks]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openAddModal = () => {
    restoredValuesRef.current = true;
    setAddDraft({ open: true, values: model.values });
  };

  const closeAddModal = (reset: boolean) => {
    setAddDraft(null);
    if (reset) model.resetForm();
  };

  const openEdit = (row: LinkRow) => {
    setEditRow(row);
    setEditNameEn(row.subjectNameEn ?? "");
    setEditNameNe(row.subjectName && row.subjectName !== row.subjectNameEn ? row.subjectName : "");
    setEditCode(row.subjectCode ?? "");
    setEditTeacher(row.teacherId ?? "");
    setEditLh(row.totalLh);
    setEditTheoryFm(row.theoryFullMarks != null ? String(row.theoryFullMarks) : "");
    setEditPracticalFm(row.practicalFullMarks != null ? String(row.practicalFullMarks) : "");
    setEditOptional(Boolean(row.isOptional));
  };

  const saveEdit = async () => {
    if (!editRow) return;
    const enTrim = editNameEn.trim();
    const neTrim = editNameNe.trim();
    const codeTrim = editCode.trim();
    if (!enTrim && !neTrim) {
      toast.error(tx("विषयको नाम अनिवार्य छ", "Subject name is required"));
      return;
    }
    if (editLh < 0 || !Number.isFinite(editLh)) {
      toast.error(tx("कुल LH सही हुनुपर्छ", "Total LH must be a valid number"));
      return;
    }
    const thVal = editTheoryFm.trim() === "" ? null : Number(editTheoryFm);
    const prVal = editPracticalFm.trim() === "" ? null : Number(editPracticalFm);
    if ((thVal !== null && (!Number.isFinite(thVal) || thVal < 0)) || (prVal !== null && (!Number.isFinite(prVal) || prVal < 0))) {
      toast.error(tx("पूर्णाङ्क सही संख्या हुनुपर्छ", "Full marks must be valid numbers"));
      return;
    }

    const primaryName = neTrim || enTrim;
    const englishName = enTrim || null;

    setSaving(true);
    try {
      // एउटै विभागमा नाम र कोड दुवै मिल्ने अर्को सक्रिय विषय छ कि जाँच गर्ने
      if (editRow.departmentId) {
        const dupRes = await supabase
          .from("subjects")
          .select("id,name,name_en,code")
          .eq("department_id", editRow.departmentId)
          .is("archived_at", null)
          .neq("id", editRow.subjectId);
        if (!dupRes.error && dupRes.data) {
          const primaryNorm = primaryName.toLowerCase();
          const enNorm = enTrim.toLowerCase();
          const codeNorm = codeTrim.toLowerCase();
          const list = asRows<{ id: string; name: string; name_en: string | null; code: string | null }>(dupRes.data);
          const isDup = list.some((sub) => {
            const sName = (sub.name ?? "").trim().toLowerCase();
            const sEn = (sub.name_en ?? "").trim().toLowerCase();
            const sCode = (sub.code ?? "").trim().toLowerCase();
            const nameMatches = sName === primaryNorm || (enNorm !== "" && (sEn === enNorm || sName === enNorm));
            return nameMatches && sCode === codeNorm;
          });
          if (isDup) {
            toast.error(tx("यो विषय (नाम र कोड) पहिले नै छ। कृपया फरक नाम वा कोड लेख्नुहोस्।", "This subject (name and code) already exists. Please use a different name or code."));
            return;
          }
        }
      }

      // १. subjects तालिकामा नाम, कोड र मेटाडेटा अपडेट गर्ने
      const subPayload: Record<string, unknown> = {
        name: primaryName,
        name_en: englishName,
        code: codeTrim || null,
        theory_full_marks: thVal,
        practical_full_marks: prVal,
        is_optional: editOptional,
      };
      let { error: subErr } = await supabase.from("subjects").update(subPayload).eq("id", editRow.subjectId);
      if (subErr && /theory_full_marks|practical_full_marks|is_optional/i.test(subErr.message)) {
        const fb = await supabase
          .from("subjects")
          .update({ name: primaryName, name_en: englishName, code: codeTrim || null })
          .eq("id", editRow.subjectId);
        subErr = fb.error;
      }
      if (subErr) {
        if (subErr.code === "23505" || /duplicate key|unique constraint/i.test(subErr.message)) {
          toast.error(tx("यो विषय (नाम र कोड) पहिले नै छ। कृपया फरक नाम वा कोड लेख्नुहोस्।", "This subject (name and code) already exists. Please use a different name or code."));
          return;
        }
        throw new Error(subErr.message);
      }

      // २. class_subjects तालिकामा शिक्षक, LH र पूर्णाङ्क अपडेट गर्ने
      const payload: Record<string, unknown> = {
        teacher_user_id: editTeacher || null,
        total_lh: editLh,
        theory_full_marks: thVal,
        practical_full_marks: prVal,
        is_optional: editOptional,
      };
      let { error } = await supabase.from("class_subjects").update(payload).eq("id", editRow.id);
      if (error && /theory_full_marks|practical_full_marks|is_optional/i.test(error.message)) {
        const fb = await supabase
          .from("class_subjects")
          .update({ teacher_user_id: editTeacher || null, total_lh: editLh })
          .eq("id", editRow.id);
        error = fb.error;
      }
      if (error) throw new Error(error.message);
      toast.success(tx("सेभ भयो", "Saved"));
      setEditRow(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (row: LinkRow) => {
    try {
      const { error } = await supabase
        .from("class_subjects")
        .update({ archived_at: row.archived ? null : new Date().toISOString() })
        .eq("id", row.id);
      if (error) throw new Error(error.message);
      toast.success(row.archived ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated"));
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const removeRow = async (row: LinkRow) => {
    if (!confirm(tx("यो कक्षा-विषय स्थायी रूपमा हटाउने?", "Permanently delete this class-subject?"))) return;
    try {
      const { error } = await supabase.from("class_subjects").delete().eq("id", row.id);
      if (error) throw new Error(error.message);
      toast.success(tx("हटाइयो", "Deleted"));
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const actionsFor = (row: LinkRow): ItemAction[] => [
    { label: tx("हेर्नुहोस् / सम्पादन", "View / Edit"), onClick: () => openEdit(row) },
    {
      label: row.archived ? tx("सक्रिय गर्नुहोस्", "Activate") : tx("निष्क्रिय गर्नुहोस्", "Deactivate"),
      onClick: () => void toggleActive(row),
    },
    { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void removeRow(row), danger: true },
  ];

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    links
      .filter((r) => !deptFilter || r.departmentId === deptFilter)
      .forEach((r) => map.set(r.classId, pick(r.className, r.classNameEn)));
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [links, deptFilter, pick]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return links.filter((r) => {
      if (!showArchived && r.archived) return false;
      if (deptFilter && r.departmentId !== deptFilter) return false;
      if (classFilter && r.classId !== classFilter) return false;
      if (!q) return true;
      return (
        r.subjectName.toLowerCase().includes(q) ||
        (r.subjectNameEn ?? "").toLowerCase().includes(q) ||
        (r.subjectCode ?? "").toLowerCase().includes(q) ||
        r.className.toLowerCase().includes(q) ||
        r.teacherName.toLowerCase().includes(q)
      );
    });
  }, [links, showArchived, deptFilter, classFilter, search]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("विषय सेटअप", "Subjects Setup")}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {tx("कक्षाअनुसार विषय, शिक्षक, LH र पूर्णाङ्क व्यवस्थापन गर्नुहोस्। सम्पादन गर्न कुनै पनि लाइनमा डबल-क्लिक गर्नुहोस्।", "Manage class subjects, teachers, LH, and full marks. Double-click any item to view or edit.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ArchivedToggle value={showArchived} onChange={setShowArchived} />
          {orgId && academicYearId && (
            <button type="button" onClick={openAddModal} className="btn inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tx("नयाँ विषय थप्नुहोस्", "Add Subject")}
            </button>
          )}
        </div>
      </div>

      {!orgId && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}
      {orgId && !academicYearId && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {tx("सक्रिय शैक्षिक वर्ष छैन। पहिले शैक्षिक वर्षमा एउटा सक्रिय वर्ष बनाउनुहोस्।", "No active academic year. Create and activate one first.")}
        </div>
      )}

      {/* Search & Class filter bar */}
      {orgId && academicYearId && links.length > 0 && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="field pl-9 text-sm"
              placeholder={tx("विषय, कोड, कक्षा वा शिक्षक खोज्नुहोस्…", "Search subject, code, class, or teacher…")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {!isDeptScoped && model.departments.items.length > 1 && (
            <select
              className="field text-sm sm:w-52"
              value={deptFilter}
              onChange={(e) => {
                setDeptFilter(e.target.value);
                setClassFilter("");
              }}
            >
              <option value="">{tx("सबै विभाग", "All departments")}</option>
              {model.departments.items.map((d) => (
                <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>
              ))}
            </select>
          )}
          <select
            className="field text-sm sm:w-56"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="">{tx("सबै कक्षा", "All classes")} ({links.filter((r) => showArchived || !r.archived).length})</option>
            {classOptions.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </div>
      )}

      {loading && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("लोड हुँदैछ…", "Loading…")}</p>}
      {loadError && <p className="text-sm text-rose-600 dark:text-rose-400">{loadError}</p>}

      {!loading && !loadError && orgId && academicYearId && visible.length === 0 && (
        <EmptyState
          title={tx("कुनै कक्षा-विषय छैन।", "No class-subjects yet.")}
          hint={tx("माथिको \"नयाँ विषय थप्नुहोस्\" बटनमा थिचेर कक्षा र विषय जोड्नुहोस्।", "Click \"Add Subject\" above to assign a subject to a class.")}
        />
      )}

      {/* List */}
      <div className="space-y-2.5">
        {visible.map((row) => {
          const primaryName = row.subjectNameEn || row.subjectName;
          const secondaryNe = row.subjectNameEn && row.subjectName !== row.subjectNameEn ? row.subjectName : null;
          const hasFm = row.theoryFullMarks != null || row.practicalFullMarks != null;
          const totalFm = (row.theoryFullMarks ?? 0) + (row.practicalFullMarks ?? 0);
          return (
            <div
              key={row.id}
              onDoubleClick={() => openEdit(row)}
              title={tx("हेर्न वा सम्पादन गर्न डबल-क्लिक गर्नुहोस्", "Double-click to view or edit")}
              className={`group cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-all hover:border-indigo-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500/60 ${row.archived ? "opacity-60" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{primaryName}</span>
                    {secondaryNe && <span className="text-xs text-slate-500 dark:text-slate-400">({secondaryNe})</span>}
                    {row.subjectCode && (
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {row.subjectCode}
                      </span>
                    )}
                    {row.archived && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        {tx("निष्क्रिय", "Inactive")}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                      <GraduationCap className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
                      {pick(row.className, row.classNameEn)}
                    </span>
                    <span>· {tx("शिक्षक", "Teacher")}: <b className="font-medium text-slate-800 dark:text-slate-200">{row.teacherName}</b></span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      LH: {row.totalLh}
                    </span>
                    {hasFm && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Award className="h-3 w-3" aria-hidden="true" />
                        {tx("पूर्णाङ्क", "FM")}: {totalFm}
                        {row.theoryFullMarks != null && ` (Th ${row.theoryFullMarks}`}
                        {row.practicalFullMarks != null ? ` / Pr ${row.practicalFullMarks})` : row.theoryFullMarks != null ? ")" : ""}
                      </span>
                    )}
                  </div>
                </div>
                <div onDoubleClick={(e) => e.stopPropagation()} className="shrink-0">
                  <ItemMenu actions={actionsFor(row)} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Subject Modal (Persisted across refresh & menu switches) */}
      {addDraft && orgId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
              <div>
                <h2 className="text-base font-bold">{tx("नयाँ कक्षा-विषय थप्नुहोस्", "Add Class Subject")}</h2>
                <p className="text-xs text-indigo-100">
                  {tx("सेभ वा रद्द नगरेसम्म भरेको विवरण सुरक्षित रहन्छ।", "Form data stays saved until you Save or Cancel.")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => closeAddModal(true)}
                className="rounded-lg p-1.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                aria-label={tx("बन्द गर्नुहोस्", "Close")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto p-5">
              <SetupHierarchyForm
                model={model}
                onSuccess={() => {
                  closeAddModal(true);
                  void refresh();
                }}
                onCancel={() => closeAddModal(true)}
              />
            </div>
          </div>
        </div>
      )}

      {/* View / Edit Modal (opened by double-click or menu) */}
      {editRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold">{editRow.subjectNameEn || editRow.subjectName}</h2>
                <p className="truncate text-xs text-indigo-100">
                  {pick(editRow.className, editRow.classNameEn)}{editRow.subjectCode ? ` · ${editRow.subjectCode}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditRow(null)}
                className="rounded-lg p-1.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                aria-label={tx("बन्द गर्नुहोस्", "Close")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("विषयको नाम (English)", "Subject Name (English)")}</span>
                  <input
                    className="field text-sm"
                    placeholder="e.g. Financial Accounting"
                    value={editNameEn}
                    onChange={(e) => setEditNameEn(e.target.value)}
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("नेपाली नाम (वैकल्पिक)", "Nepali Name (optional)")}</span>
                  <input
                    className="field text-sm"
                    placeholder={tx("नेपाली नाम", "Nepali name")}
                    value={editNameNe}
                    onChange={(e) => setEditNameNe(e.target.value)}
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("विषय कोड (वैकल्पिक)", "Subject Code (optional)")}</span>
                  <input
                    className="field text-sm"
                    placeholder="e.g. MGT 211"
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                  />
                </label>

                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("शिक्षक", "Teacher")}</span>
                  <select
                    className="field text-sm"
                    value={editTeacher}
                    onChange={(e) => setEditTeacher(e.target.value)}
                    disabled={teachers.status === "loading"}
                  >
                    <option value="">{tx("पछि तोक्नुहोस्", "Assign later")}</option>
                    {teachers.items.map((t) => (
                      <option key={t.user_id} value={t.user_id}>{t.full_name}{t.isAdmin ? " (Admin)" : ""}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("कुल LH", "Total LH")}</span>
                  <input className="field text-sm" type="number" min={0} value={editLh} onChange={(e) => setEditLh(Number(e.target.value))} />
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("सैद्धान्तिक पूर्णाङ्क (Theory FM)", "Theory Full Marks")}</span>
                  <input
                    className="field text-sm"
                    type="number"
                    min={0}
                    max={500}
                    placeholder={tx("जस्तै 60 वा 100", "e.g. 60 or 100")}
                    value={editTheoryFm}
                    onChange={(e) => setEditTheoryFm(e.target.value)}
                  />
                </label>

                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">{tx("प्रयोगात्मक पूर्णाङ्क (Practical FM)", "Practical Full Marks")}</span>
                  <input
                    className="field text-sm"
                    type="number"
                    min={0}
                    max={500}
                    placeholder={tx("जस्तै 40 वा 0", "e.g. 40 or 0")}
                    value={editPracticalFm}
                    onChange={(e) => setEditPracticalFm(e.target.value)}
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2.5 text-sm font-medium text-slate-800 sm:col-span-2 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-slate-100">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    checked={editOptional}
                    onChange={(e) => setEditOptional(e.target.checked)}
                  />
                  <span>{tx("वैकल्पिक विषय हो? (Optional Subject — विद्यार्थी छनोट गरेर असाइन गरिन्छ)", "Is Optional Subject? (assigned to selected students)")}</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
                <button type="button" className="btn-ghost" onClick={() => setEditRow(null)}>
                  {tx("रद्द", "Cancel")}
                </button>
                <button type="button" className="btn inline-flex items-center gap-1.5" disabled={saving} onClick={() => void saveEdit()}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saving ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
