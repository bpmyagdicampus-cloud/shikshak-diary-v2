import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { GraduationCap, Layers, Plus, Save, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";
import { useAuth } from "../lib/auth";
import { asRows, writeOp } from "../lib/crud";
import { usePersistedModal } from "../hooks/usePersistedModal";
import EmptyState from "../components/common/EmptyState";
import ItemMenu, { ArchivedToggle, type ItemAction } from "../components/ItemMenu";

interface DeptLite {
  id: string;
  name: string;
  name_en: string | null;
}

interface ProgLite {
  id: string;
  name: string;
  name_en: string | null;
  department_id: string;
}

interface ClassRow {
  id: string;
  name: string;
  name_en: string | null;
  department_id: string;
  program_id: string | null;
  archived: boolean;
}

interface SectionRow {
  id: string;
  name: string;
  class_id: string;
  archived: boolean;
}

interface RawClass {
  id: string;
  name: string;
  name_en: string | null;
  department_id: string;
  program_id: string | null;
  archived_at: string | null;
}

interface RawSection {
  id: string;
  name: string;
  class_id: string;
  archived_at: string | null;
}

type Kind = "class" | "section";

type ModalState =
  | { mode: "new-class"; departmentId: string; programId: string; name: string }
  | { mode: "edit-class"; id: string; departmentId: string; programId: string; name: string }
  | { mode: "new-section"; classId: string; className: string; name: string }
  | { mode: "edit-section"; id: string; className: string; name: string };

export default function Classes() {
  const { tx, pick } = useT();
  const { can, activeMemberships } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const isDeptScoped = !can.campusAdmin && can.deptHead;
  const myDeptIds = useMemo(
    () =>
      activeMemberships
        .filter((m) => m.role === "department_head" && m.department_id)
        .map((m) => m.department_id as string),
    [activeMemberships]
  );

  const [yearId, setYearId] = useState<string | null>(null);
  const [depts, setDepts] = useState<DeptLite[]>([]);
  const [progs, setProgs] = useState<ProgLite[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);

  const [modal, setModal] = useState<ModalState | null>(null);
  const isNewModal = useCallback((m: ModalState) => m.mode === "new-class" || m.mode === "new-section", []);
  usePersistedModal<ModalState>("setup_class_modal", modal, setModal, isNewModal);

  const refresh = useCallback(async () => {
    if (!orgId) {
      setYearId(null);
      setClasses([]);
      setSections([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [yr, d, p] = await Promise.all([
        supabase.from("academic_years").select("id").eq("org_id", orgId).eq("is_active", true).is("archived_at", null).maybeSingle(),
        supabase.from("departments").select("id,name,name_en").eq("org_id", orgId).is("archived_at", null).order("name"),
        supabase.from("programs").select("id,name,name_en,department_id").eq("org_id", orgId).is("archived_at", null).order("name"),
      ]);
      if (yr.error) throw new Error(yr.error.message);
      if (d.error) throw new Error(d.error.message);
      if (p.error) throw new Error(p.error.message);
      const activeYear = (yr.data as { id: string } | null)?.id ?? null;
      setYearId(activeYear);
      const allDepts = asRows<DeptLite>(d.data);
      const allProgs = asRows<ProgLite>(p.data);
      setDepts(isDeptScoped ? allDepts.filter((x) => myDeptIds.includes(x.id)) : allDepts);
      setProgs(isDeptScoped ? allProgs.filter((x) => myDeptIds.includes(x.department_id)) : allProgs);

      if (!activeYear) {
        setClasses([]);
        setSections([]);
        return;
      }

      const cRes = await supabase
        .from("classes")
        .select("id,name,name_en,department_id,program_id,archived_at")
        .eq("org_id", orgId)
        .eq("academic_year_id", activeYear)
        .order("name");
      if (cRes.error) throw new Error(cRes.error.message);
      const allRawClasses = asRows<RawClass>(cRes.data);
      const rawClasses = isDeptScoped
        ? allRawClasses.filter((c) => myDeptIds.includes(c.department_id))
        : allRawClasses;
      setClasses(
        rawClasses.map((c) => ({
          id: c.id,
          name: c.name,
          name_en: c.name_en,
          department_id: c.department_id,
          program_id: c.program_id,
          archived: c.archived_at !== null,
        }))
      );

      const classIds = rawClasses.map((c) => c.id);
      if (!classIds.length) {
        setSections([]);
        return;
      }
      const sRes = await supabase.from("sections").select("id,name,class_id,archived_at").in("class_id", classIds).order("name");
      if (sRes.error) throw new Error(sRes.error.message);
      setSections(
        asRows<RawSection>(sRes.data).map((s) => ({
          id: s.id,
          name: s.name,
          class_id: s.class_id,
          archived: s.archived_at !== null,
        }))
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [orgId, isDeptScoped, myDeptIds]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const deptLabel = (id: string) => {
    const d = depts.find((x) => x.id === id);
    return d ? pick(d.name, d.name_en) : "—";
  };
  const progLabel = (id: string | null) => {
    const p = progs.find((x) => x.id === id);
    return p ? pick(p.name, p.name_en) : null;
  };
  const table = (kind: Kind) => (kind === "class" ? "classes" : "sections");

  const handleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modal || !orgId) return;
    setBusy(true);
    let ok = false;

    if (modal.mode === "new-class") {
      if (!yearId || !modal.departmentId || !modal.name.trim()) {
        setBusy(false);
        return;
      }
      ok = await writeOp(
        () =>
          supabase.from("classes").insert({
            org_id: orgId,
            academic_year_id: yearId,
            department_id: modal.departmentId,
            program_id: modal.programId || null,
            name: modal.name.trim(),
          }),
        tx("कक्षा थपियो", "Class added")
      );
    } else if (modal.mode === "edit-class") {
      if (!modal.name.trim()) {
        setBusy(false);
        return;
      }
      ok = await writeOp(
        () =>
          supabase
            .from("classes")
            .update({
              department_id: modal.departmentId,
              program_id: modal.programId || null,
              name: modal.name.trim(),
            })
            .eq("id", modal.id),
        tx("सेभ भयो", "Saved")
      );
    } else if (modal.mode === "new-section") {
      if (!modal.name.trim()) {
        setBusy(false);
        return;
      }
      ok = await writeOp(
        () => supabase.from("sections").insert({ class_id: modal.classId, name: modal.name.trim() }),
        tx("सेक्सन थपियो", "Section added")
      );
    } else if (modal.mode === "edit-section") {
      if (!modal.name.trim()) {
        setBusy(false);
        return;
      }
      ok = await writeOp(
        () => supabase.from("sections").update({ name: modal.name.trim() }).eq("id", modal.id),
        tx("सेभ भयो", "Saved")
      );
    }

    setBusy(false);
    if (ok) {
      setModal(null);
      await refresh();
    }
  };

  const toggleArchive = async (kind: Kind, id: string, archived: boolean) => {
    setBusy(true);
    await writeOp(
      () => supabase.from(table(kind)).update({ archived_at: archived ? null : new Date().toISOString() }).eq("id", id),
      archived ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")
    );
    setBusy(false);
    await refresh();
  };

  const remove = async (kind: Kind, id: string) => {
    if (!confirm(tx("स्थायी रूपमा मेटाउने?", "Permanently delete?"))) return;
    setBusy(true);
    await writeOp(() => supabase.from(table(kind)).delete().eq("id", id), tx("मेटियो", "Deleted"));
    setBusy(false);
    await refresh();
  };

  const classActions = (c: ClassRow): ItemAction[] => [
    {
      label: tx("सम्पादन", "Edit"),
      onClick: () =>
        setModal({
          mode: "edit-class",
          id: c.id,
          departmentId: c.department_id,
          programId: c.program_id ?? "",
          name: c.name,
        }),
    },
    {
      label: tx("सेक्सन थप्नुहोस्", "Add section"),
      onClick: () => setModal({ mode: "new-section", classId: c.id, className: pick(c.name, c.name_en), name: "" }),
    },
    {
      label: c.archived ? tx("सक्रिय गर्नुहोस्", "Activate") : tx("निष्क्रिय गर्नुहोस्", "Deactivate"),
      onClick: () => void toggleArchive("class", c.id, c.archived),
    },
    { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void remove("class", c.id), danger: true },
  ];

  const sectionActions = (s: SectionRow, className: string): ItemAction[] => [
    { label: tx("सम्पादन", "Edit"), onClick: () => setModal({ mode: "edit-section", id: s.id, className, name: s.name }) },
    {
      label: s.archived ? tx("सक्रिय गर्नुहोस्", "Activate") : tx("निष्क्रिय गर्नुहोस्", "Deactivate"),
      onClick: () => void toggleArchive("section", s.id, s.archived),
    },
    { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void remove("section", s.id), danger: true },
  ];

  const visibleClasses = classes.filter((c) => showArchived || !c.archived);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <GraduationCap className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("कक्षा र सेक्सन", "Classes & Sections")}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {tx("सक्रिय शैक्षिक वर्षका कक्षा र सेक्सनहरू व्यवस्थित गर्नुहोस्। सम्पादन गर्न डबल-क्लिक गर्नुहोस्।", "Manage classes and sections for the active academic year. Double-click any item to edit.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ArchivedToggle value={showArchived} onChange={setShowArchived} />
          {orgId && yearId && (
            <button
              type="button"
              onClick={() => setModal({ mode: "new-class", departmentId: depts[0]?.id ?? "", programId: "", name: "" })}
              className="btn inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tx("नयाँ कक्षा थप्नुहोस्", "Add Class")}
            </button>
          )}
        </div>
      </div>

      {!orgId && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}
      {orgId && !yearId && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
          {tx("सक्रिय शैक्षिक वर्ष छैन। पहिले शैक्षिक वर्षमा एउटा सक्रिय वर्ष बनाउनुहोस्।", "No active academic year. Create and activate one first.")}
        </div>
      )}
      {loadError && <p className="text-sm text-rose-600 dark:text-rose-400">{loadError}</p>}
      {loading && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("लोड हुँदैछ…", "Loading…")}</p>}

      {!loading && orgId && yearId && visibleClasses.length === 0 && (
        <EmptyState
          title={tx("कुनै कक्षा छैन।", "No classes yet.")}
          hint={tx("माथिको \"नयाँ कक्षा थप्नुहोस्\" बटनमा थिचेर कक्षा सिर्जना गर्नुहोस्।", "Click \"Add Class\" above to create a class.")}
        />
      )}

      {/* List */}
      <div className="space-y-3">
        {visibleClasses.map((c) => {
          const mySections = sections.filter((s) => s.class_id === c.id && (showArchived || !s.archived));
          const cTitle = pick(c.name, c.name_en);
          const pLabel = progLabel(c.program_id);
          return (
            <div
              key={c.id}
              className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-900 sm:p-5 ${c.archived ? "opacity-60" : ""}`}
            >
              <div
                onDoubleClick={() =>
                  setModal({
                    mode: "edit-class",
                    id: c.id,
                    departmentId: c.department_id,
                    programId: c.program_id ?? "",
                    name: c.name,
                  })
                }
                title={tx("कक्षा सम्पादन गर्न डबल-क्लिक गर्नुहोस्", "Double-click to edit class")}
                className="flex cursor-pointer items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{cTitle}</h3>
                    {c.archived && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        {tx("निष्क्रिय", "Inactive")}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {deptLabel(c.department_id)}
                    </span>
                    {pLabel && (
                      <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {pLabel}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5" onDoubleClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => setModal({ mode: "new-section", classId: c.id, className: cTitle, name: "" })}
                    className="btn-ghost h-8 px-2.5 text-xs"
                  >
                    + {tx("सेक्सन", "Section")}
                  </button>
                  <ItemMenu actions={classActions(c)} />
                </div>
              </div>

              {mySections.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {mySections.map((s) => (
                    <div
                      key={s.id}
                      onDoubleClick={() => setModal({ mode: "edit-section", id: s.id, className: cTitle, name: s.name })}
                      title={tx("सेक्सन सम्पादन गर्न डबल-क्लिक गर्नुहोस्", "Double-click to edit section")}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-2.5 pr-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 ${s.archived ? "opacity-60" : ""}`}
                    >
                      <Layers className="h-3.5 w-3.5 text-indigo-500" aria-hidden="true" />
                      <span>{tx("सेक्सन", "Section")} {s.name}</span>
                      <div onDoubleClick={(e) => e.stopPropagation()}>
                        <ItemMenu actions={sectionActions(s, cTitle)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal (Persisted for new entries) */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-5">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
              <div>
                <h2 className="text-base font-bold">
                  {modal.mode === "new-class" && tx("नयाँ कक्षा थप्नुहोस्", "Add New Class")}
                  {modal.mode === "edit-class" && tx("कक्षा सम्पादन गर्नुहोस्", "Edit Class")}
                  {modal.mode === "new-section" && tx("नयाँ सेक्सन थप्नुहोस्", "Add New Section")}
                  {modal.mode === "edit-section" && tx("सेक्सन सम्पादन गर्नुहोस्", "Edit Section")}
                </h2>
                {(modal.mode === "new-class" || modal.mode === "new-section") && (
                  <p className="text-xs text-indigo-100">
                    {tx("सेभ वा रद्द नगरेसम्म विवरण सुरक्षित रहन्छ।", "Draft stays saved until you Save or Cancel.")}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg p-1.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                aria-label={tx("बन्द गर्नुहोस्", "Close")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="space-y-4 p-5">
              {(modal.mode === "new-class" || modal.mode === "edit-class") && (
                <>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("विभाग *", "Department *")}
                    </span>
                    <select
                      className="field text-sm"
                      required
                      value={modal.departmentId}
                      onChange={(e) => setModal({ ...modal, departmentId: e.target.value, programId: "" })}
                    >
                      <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
                      {depts.map((d) => (
                        <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("कार्यक्रम (वैकल्पिक)", "Program (optional)")}
                    </span>
                    <select
                      className="field text-sm"
                      value={modal.programId}
                      disabled={!modal.departmentId}
                      onChange={(e) => setModal({ ...modal, programId: e.target.value })}
                    >
                      <option value="">{tx("कार्यक्रम छान्नुहोस्…", "Select program…")}</option>
                      {progs
                        .filter((p) => p.department_id === modal.departmentId)
                        .map((p) => (
                          <option key={p.id} value={p.id}>{pick(p.name, p.name_en)}</option>
                        ))}
                    </select>
                  </label>

                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("कक्षाको नाम *", "Class name *")}
                    </span>
                    <input
                      className="field text-sm"
                      required
                      autoFocus
                      placeholder={tx("जस्तै MBS III Sem / BBS 1st Year", "e.g. MBS III Sem / BBS 1st Year")}
                      value={modal.name}
                      onChange={(e) => setModal({ ...modal, name: e.target.value })}
                    />
                  </label>
                </>
              )}

              {(modal.mode === "new-section" || modal.mode === "edit-section") && (
                <>
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {tx("कक्षा", "Class")}: <b>{modal.className}</b>
                  </p>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("सेक्सनको नाम *", "Section name *")}
                    </span>
                    <input
                      className="field text-sm"
                      required
                      autoFocus
                      placeholder={tx("जस्तै A, B, English Group", "e.g. A, B, English Group")}
                      value={modal.name}
                      onChange={(e) => setModal({ ...modal, name: e.target.value })}
                    />
                  </label>
                </>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
                <button type="button" className="btn-ghost" onClick={() => setModal(null)}>
                  {tx("रद्द", "Cancel")}
                </button>
                <button type="submit" className="btn inline-flex items-center gap-1.5" disabled={busy}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {busy ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
