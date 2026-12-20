import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Building2, GraduationCap, Plus, Save, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import EmptyState from "../components/common/EmptyState";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { usePersistedModal } from "../hooks/usePersistedModal";
import ItemMenu, { ArchivedToggle, type ItemAction } from "../components/ItemMenu";

interface DeptRow {
  id: string;
  name: string;
  name_en: string | null;
  archived: boolean;
}

interface ProgRow {
  id: string;
  name: string;
  name_en: string | null;
  full_name: string | null;
  department_id: string;
  archived: boolean;
}

interface RawDept {
  id: string;
  name: string;
  name_en: string | null;
  archived_at: string | null;
}

interface RawProg {
  id: string;
  name: string;
  name_en: string | null;
  full_name?: string | null;
  department_id: string;
  archived_at: string | null;
}

type Kind = "dept" | "prog";

type ModalState =
  | { mode: "new-dept"; name: string }
  | { mode: "edit-dept"; id: string; name: string }
  | { mode: "new-prog"; departmentId: string; name: string; fullName: string }
  | { mode: "edit-prog"; id: string; departmentId: string; name: string; fullName: string };

export default function Departments() {
  const { tx, pick } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);

  const [depts, setDepts] = useState<DeptRow[]>([]);
  const [progs, setProgs] = useState<ProgRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);

  const [modal, setModal] = useState<ModalState | null>(null);
  const isNewModal = useCallback((m: ModalState) => m.mode === "new-dept" || m.mode === "new-prog", []);
  usePersistedModal<ModalState>("setup_dept_prog_modal", modal, setModal, isNewModal);

  const refresh = useCallback(async () => {
    if (!orgId) {
      setDepts([]);
      setProgs([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const d = await supabase
        .from("departments")
        .select("id,name,name_en,archived_at")
        .eq("org_id", orgId)
        .order("name");
      if (d.error) throw new Error(d.error.message);

      let progRows: RawProg[] = [];
      const p = await supabase
        .from("programs")
        .select("id,name,name_en,full_name,department_id,archived_at")
        .eq("org_id", orgId)
        .order("name");
      if (p.error && /full_name/i.test(p.error.message)) {
        const fb = await supabase
          .from("programs")
          .select("id,name,name_en,department_id,archived_at")
          .eq("org_id", orgId)
          .order("name");
        if (fb.error) throw new Error(fb.error.message);
        progRows = asRows<RawProg>(fb.data);
      } else if (p.error) {
        throw new Error(p.error.message);
      } else {
        progRows = asRows<RawProg>(p.data);
      }

      setDepts(
        asRows<RawDept>(d.data).map((x) => ({
          id: x.id,
          name: x.name,
          name_en: x.name_en,
          archived: x.archived_at !== null,
        }))
      );
      setProgs(
        progRows.map((x) => ({
          id: x.id,
          name: x.name,
          name_en: x.name_en,
          full_name: x.full_name ?? null,
          department_id: x.department_id,
          archived: x.archived_at !== null,
        }))
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const tableOf = (kind: Kind) => (kind === "dept" ? "departments" : "programs");

  const handleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modal || !orgId) return;
    setBusy(true);
    let ok = false;

    if (modal.mode === "new-dept") {
      if (!modal.name.trim()) {
        setBusy(false);
        return;
      }
      ok = await writeOp(
        () => supabase.from("departments").insert({ org_id: orgId, name: modal.name.trim() }),
        tx("विभाग थपियो", "Department added")
      );
    } else if (modal.mode === "edit-dept") {
      if (!modal.name.trim()) {
        setBusy(false);
        return;
      }
      ok = await writeOp(
        () => supabase.from("departments").update({ name: modal.name.trim() }).eq("id", modal.id),
        tx("सेभ भयो", "Saved")
      );
    } else if (modal.mode === "new-prog") {
      if (!modal.departmentId || !modal.name.trim()) {
        setBusy(false);
        return;
      }
      const fn = modal.fullName.trim() || null;
      ok = await writeOp(async () => {
        const res = await supabase.from("programs").insert({
          org_id: orgId,
          department_id: modal.departmentId,
          name: modal.name.trim(),
          full_name: fn,
        });
        if (res.error && /full_name/i.test(res.error.message)) {
          return supabase.from("programs").insert({
            org_id: orgId,
            department_id: modal.departmentId,
            name: modal.name.trim(),
          });
        }
        return res;
      }, tx("कार्यक्रम थपियो", "Program added"));
    } else if (modal.mode === "edit-prog") {
      if (!modal.name.trim()) {
        setBusy(false);
        return;
      }
      const fn = modal.fullName.trim() || null;
      ok = await writeOp(async () => {
        const res = await supabase
          .from("programs")
          .update({ department_id: modal.departmentId, name: modal.name.trim(), full_name: fn })
          .eq("id", modal.id);
        if (res.error && /full_name/i.test(res.error.message)) {
          return supabase
            .from("programs")
            .update({ department_id: modal.departmentId, name: modal.name.trim() })
            .eq("id", modal.id);
        }
        return res;
      }, tx("सेभ भयो", "Saved"));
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
      () =>
        supabase
          .from(tableOf(kind))
          .update({ archived_at: archived ? null : new Date().toISOString() })
          .eq("id", id),
      archived ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")
    );
    setBusy(false);
    await refresh();
  };

  const remove = async (kind: Kind, id: string) => {
    if (!confirm(tx("स्थायी रूपमा मेटाउने?", "Permanently delete?"))) return;
    setBusy(true);
    await writeOp(() => supabase.from(tableOf(kind)).delete().eq("id", id), tx("मेटियो", "Deleted"));
    setBusy(false);
    await refresh();
  };

  const deptActions = (d: DeptRow): ItemAction[] => [
    { label: tx("सम्पादन", "Edit"), onClick: () => setModal({ mode: "edit-dept", id: d.id, name: d.name }) },
    { label: tx("कार्यक्रम थप्नुहोस्", "Add program"), onClick: () => setModal({ mode: "new-prog", departmentId: d.id, name: "", fullName: "" }) },
    {
      label: d.archived ? tx("सक्रिय गर्नुहोस्", "Activate") : tx("निष्क्रिय गर्नुहोस्", "Deactivate"),
      onClick: () => void toggleArchive("dept", d.id, d.archived),
    },
    { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void remove("dept", d.id), danger: true },
  ];

  const progActions = (p: ProgRow): ItemAction[] => [
    {
      label: tx("सम्पादन", "Edit"),
      onClick: () =>
        setModal({
          mode: "edit-prog",
          id: p.id,
          departmentId: p.department_id,
          name: p.name,
          fullName: p.full_name ?? "",
        }),
    },
    {
      label: p.archived ? tx("सक्रिय गर्नुहोस्", "Activate") : tx("निष्क्रिय गर्नुहोस्", "Deactivate"),
      onClick: () => void toggleArchive("prog", p.id, p.archived),
    },
    { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void remove("prog", p.id), danger: true },
  ];

  const visibleDepts = depts.filter((d) => showArchived || !d.archived);
  const deptLabel = (d: DeptRow) => pick(d.name, d.name_en);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Building2 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("विभाग र कार्यक्रम", "Departments & Programs")}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {tx("शैक्षिक विभाग र डिग्री कार्यक्रमहरू व्यवस्थित गर्नुहोस्। सम्पादन गर्न डबल-क्लिक गर्नुहोस्।", "Organize academic departments and degree programs. Double-click any item to edit.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ArchivedToggle value={showArchived} onChange={setShowArchived} />
          {orgId && (
            <>
              <button
                type="button"
                onClick={() => setModal({ mode: "new-dept", name: "" })}
                className="btn inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {tx("नयाँ विभाग", "Add Department")}
              </button>
              <button
                type="button"
                onClick={() =>
                  setModal({
                    mode: "new-prog",
                    departmentId: depts.find((d) => !d.archived)?.id ?? "",
                    name: "",
                    fullName: "",
                  })
                }
                disabled={depts.filter((d) => !d.archived).length === 0}
                className="btn-ghost inline-flex items-center gap-1.5 border border-indigo-200 dark:border-indigo-500/40"
              >
                <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {tx("नयाँ कार्यक्रम", "Add Program")}
              </button>
            </>
          )}
        </div>
      </div>

      {!orgId && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}
      {loadError && <p className="text-sm text-rose-600 dark:text-rose-400">{loadError}</p>}
      {loading && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("लोड हुँदैछ…", "Loading…")}</p>}

      {!loading && orgId && visibleDepts.length === 0 && (
        <EmptyState
          title={tx("कुनै विभाग छैन।", "No departments yet.")}
          hint={tx("माथिको \"नयाँ विभाग\" बटनमा थिचेर पहिलो विभाग थप्नुहोस्।", "Click \"Add Department\" above to create your first department.")}
        />
      )}

      {/* List-only default view */}
      <div className="space-y-3.5">
        {visibleDepts.map((d) => {
          const myProgs = progs.filter((p) => p.department_id === d.id && (showArchived || !p.archived));
          const count = myProgs.length;
          return (
            <div
              key={d.id}
              className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-900 sm:p-5 ${d.archived ? "opacity-60" : ""}`}
            >
              <div
                onDoubleClick={() => setModal({ mode: "edit-dept", id: d.id, name: d.name })}
                title={tx("विभाग सम्पादन गर्न डबल-क्लिक गर्नुहोस्", "Double-click to edit department")}
                className="flex cursor-pointer items-center justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">{deptLabel(d)}</h3>
                      {d.archived && (
                        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {tx("निष्क्रिय", "Inactive")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2" onDoubleClick={(e) => e.stopPropagation()}>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {tx(`${count} कार्यक्रम`, `${count} ${count === 1 ? "program" : "programs"}`)}
                  </span>
                  <ItemMenu actions={deptActions(d)} />
                </div>
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {myProgs.map((p) => (
                  <div
                    key={p.id}
                    onDoubleClick={() =>
                      setModal({
                        mode: "edit-prog",
                        id: p.id,
                        departmentId: p.department_id,
                        name: p.name,
                        fullName: p.full_name ?? "",
                      })
                    }
                    title={tx("कार्यक्रम सम्पादन गर्न डबल-क्लिक गर्नुहोस्", "Double-click to edit program")}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 transition-colors hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700/80 dark:bg-slate-800/60 dark:hover:border-indigo-500/50 dark:hover:bg-slate-800 ${p.archived ? "opacity-60" : ""}`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">{pick(p.name, p.name_en)}</span>
                        {p.full_name && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">— {p.full_name}</span>
                        )}
                        {p.archived && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                            {tx("निष्क्रिय", "Inactive")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0" onDoubleClick={(e) => e.stopPropagation()}>
                      <ItemMenu actions={progActions(p)} />
                    </div>
                  </div>
                ))}
                {count === 0 && (
                  <EmptyState
                    compact
                    title={tx("कार्यक्रम छैन", "No programs")}
                    hint={tx("\"नयाँ कार्यक्रम\" बटनबाट यो विभागको कार्यक्रम थप्नुहोस्।", "Use \"Add Program\" to add a program under this department.")}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Modal (Persisted for new entries) */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
              <div>
                <h2 className="text-base font-bold">
                  {modal.mode === "new-dept" && tx("नयाँ विभाग थप्नुहोस्", "Add New Department")}
                  {modal.mode === "edit-dept" && tx("विभाग सम्पादन गर्नुहोस्", "Edit Department")}
                  {modal.mode === "new-prog" && tx("नयाँ कार्यक्रम थप्नुहोस्", "Add New Program")}
                  {modal.mode === "edit-prog" && tx("कार्यक्रम सम्पादन गर्नुहोस्", "Edit Program")}
                </h2>
                {(modal.mode === "new-dept" || modal.mode === "new-prog") && (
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
              {(modal.mode === "new-dept" || modal.mode === "edit-dept") && (
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {tx("विभागको नाम *", "Department name *")}
                  </span>
                  <input
                    className="field text-sm"
                    required
                    autoFocus
                    placeholder={tx("जस्तै Management / Humanities", "e.g. Management / Humanities")}
                    value={modal.name}
                    onChange={(e) => setModal({ ...modal, name: e.target.value })}
                  />
                </label>
              )}

              {(modal.mode === "new-prog" || modal.mode === "edit-prog") && (
                <>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("विभाग *", "Department *")}
                    </span>
                    <select
                      className="field text-sm"
                      required
                      value={modal.departmentId}
                      onChange={(e) => setModal({ ...modal, departmentId: e.target.value })}
                    >
                      <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
                      {depts
                        .filter((d) => !d.archived || d.id === modal.departmentId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>{deptLabel(d)}</option>
                        ))}
                    </select>
                  </label>

                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("कार्यक्रमको छोटो नाम *", "Program short name *")}
                    </span>
                    <input
                      className="field text-sm"
                      required
                      autoFocus
                      placeholder={tx("जस्तै MBS, BBS, B.Ed.", "e.g. MBS, BBS, B.Ed.")}
                      value={modal.name}
                      onChange={(e) => setModal({ ...modal, name: e.target.value })}
                    />
                  </label>

                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tx("कार्यक्रमको पूरा नाम (वैकल्पिक)", "Program full name (optional)")}
                    </span>
                    <input
                      className="field text-sm"
                      placeholder={tx("जस्तै Master of Business Studies", "e.g. Master of Business Studies")}
                      value={modal.fullName}
                      onChange={(e) => setModal({ ...modal, fullName: e.target.value })}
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
