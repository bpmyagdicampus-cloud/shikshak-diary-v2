import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import EmptyState from "../components/common/EmptyState";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import ItemMenu, { ArchivedToggle, type ItemAction } from "../components/ItemMenu";
import { InlineEdit } from "../components/EntryRow";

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
  department_id: string;
  archived_at: string | null;
}

type Kind = "dept" | "prog";

export default function Departments() {
  const { tx, pick } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);

  const [depts, setDepts] = useState<DeptRow[]>([]);
  const [progs, setProgs] = useState<ProgRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);

  const [newDeptName, setNewDeptName] = useState("");
  const [newProgDept, setNewProgDept] = useState("");
  const [newProgName, setNewProgName] = useState("");

  const [viewKey, setViewKey] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ kind: Kind; id: string } | null>(null);
  const [editName, setEditName] = useState("");

  const refresh = useCallback(async () => {
    if (!orgId) {
      setDepts([]);
      setProgs([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [d, p] = await Promise.all([
        supabase.from("departments").select("id,name,name_en,archived_at").eq("org_id", orgId).order("name"),
        supabase.from("programs").select("id,name,name_en,department_id,archived_at").eq("org_id", orgId).order("name"),
      ]);
      if (d.error) throw new Error(d.error.message);
      if (p.error) throw new Error(p.error.message);
      setDepts(
        asRows<RawDept>(d.data).map((x) => ({
          id: x.id,
          name: x.name,
          name_en: x.name_en,
          archived: x.archived_at !== null,
        }))
      );
      setProgs(
        asRows<RawProg>(p.data).map((x) => ({
          id: x.id,
          name: x.name,
          name_en: x.name_en,
          department_id: x.department_id,
          archived: x.archived_at !== null,
        }))
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const tableOf = (kind: Kind) => (kind === "dept" ? "departments" : "programs");

  const createDept = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !newDeptName.trim()) return;
    setBusy(true);
    const ok = await writeOp(
      () =>
        supabase.from("departments").insert({
          org_id: orgId,
          name: newDeptName.trim(),
        }),
      tx("विभाग थपियो", "Department added")
    );
    setBusy(false);
    if (ok) {
      setNewDeptName("");
      await refresh();
    }
  };

  const createProg = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !newProgDept || !newProgName.trim()) return;
    setBusy(true);
    const ok = await writeOp(
      () =>
        supabase.from("programs").insert({
          org_id: orgId,
          department_id: newProgDept,
          name: newProgName.trim(),
        }),
      tx("कार्यक्रम थपियो", "Program added")
    );
    setBusy(false);
    if (ok) {
      setNewProgName("");
      await refresh();
    }
  };

  const startEdit = (kind: Kind, id: string, name: string) => {
    setViewKey(null);
    setEdit({ kind, id });
    setEditName(name);
  };

  const saveEdit = async () => {
    if (!edit) return;
    const name = editName.trim();
    if (!name) return;
    setBusy(true);
    const patch = { name };
    const ok = await writeOp(
      () => supabase.from(tableOf(edit.kind)).update(patch).eq("id", edit.id),
      tx("सेभ भयो", "Saved")
    );
    setBusy(false);
    if (ok) {
      setEdit(null);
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

  const actionsFor = (
    kind: Kind,
    id: string,
    archived: boolean,
    name: string
  ): ItemAction[] => {
    const key = `${kind}:${id}`;
    return [
      { label: tx("हेर्नुहोस्", "View"), onClick: () => setViewKey(viewKey === key ? null : key) },
      { label: tx("सम्पादन", "Edit"), onClick: () => startEdit(kind, id, name) },
      {
        label: archived ? tx("सक्रिय गर्नुहोस्", "Activate") : tx("निष्क्रिय गर्नुहोस्", "Deactivate"),
        onClick: () => void toggleArchive(kind, id, archived),
      },
      { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void remove(kind, id), danger: true },
    ];
  };

  const visibleDepts = depts.filter((d) => showArchived || !d.archived);
  const deptNameEn = (d: DeptRow) => pick(d.name, d.name_en);

  const FIELD = "field h-10 sm:h-9 text-base sm:text-sm rounded-lg";
  const CARD = "rounded-xl border border-slate-200 bg-white shadow-sm";
  const BTN = "btn h-10 sm:h-9 w-full sm:w-auto sm:self-end inline-flex items-center justify-center gap-1.5 rounded-lg px-4";

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* शीर्षक */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-2">
        <div>
          <h1 className="page-title">{tx("विभाग र कार्यक्रम", "Departments & Programs")}</h1>
          <p className="text-sm text-slate-500 mt-1">{tx("शैक्षिक विभाग र डिग्री कार्यक्रमहरू व्यवस्थित गर्नुहोस्।", "Organize academic departments and degree programs.")}</p>
        </div>
        <ArchivedToggle value={showArchived} onChange={setShowArchived} />
      </div>

      {!orgId && <p className="text-sm text-slate-500">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}

      {/* नयाँ विभाग / कार्यक्रम फारम */}
      {orgId && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
          <form onSubmit={createDept} className={`${CARD} p-4 sm:p-6 flex flex-col justify-between gap-4`}>
            <div className="space-y-3">
              <h2 className="card-title">{tx("नयाँ विभाग", "New department")}</h2>
              <input className={FIELD} required placeholder={tx("विभागको नाम", "Department name")} value={newDeptName} onChange={(e) => setNewDeptName(e.target.value)} />
            </div>
            <button className={BTN} disabled={busy}>
              <span aria-hidden="true">+</span>{tx("विभाग थप्नुहोस्", "Add Department")}
            </button>
          </form>

          <form onSubmit={createProg} className={`${CARD} p-4 sm:p-6 flex flex-col justify-between gap-4`}>
            <div className="space-y-3">
              <h2 className="card-title">{tx("नयाँ कार्यक्रम", "New program")}</h2>
              <select className={FIELD} required value={newProgDept} onChange={(e) => setNewProgDept(e.target.value)}>
                <option value="">{tx("विभाग छान्नुहोस्", "Select department")}</option>
                {depts.filter((d) => !d.archived).map((d) => (
                  <option key={d.id} value={d.id}>{deptNameEn(d)}</option>
                ))}
              </select>
              <input className={FIELD} required placeholder={tx("कार्यक्रमको नाम", "Program name")} value={newProgName} onChange={(e) => setNewProgName(e.target.value)} />
            </div>
            <button className={BTN} disabled={busy}>
              <span aria-hidden="true">+</span>{tx("कार्यक्रम थप्नुहोस्", "Add Program")}
            </button>
          </form>
        </div>
      )}

      {loading && <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>}

      {/* विभाग सूची */}
      <div className="space-y-3 sm:space-y-4">
        {visibleDepts.map((d) => {
          const key = `dept:${d.id}`;
          const myProgs = progs.filter((p) => p.department_id === d.id && (showArchived || !p.archived));
          const count = myProgs.length;
          return (
            <div key={d.id} className={`${CARD} p-4 sm:p-5 ${d.archived ? "opacity-60" : ""}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center gap-2">
                  <h3 className="truncate card-title">{deptNameEn(d)}</h3>
                  {d.archived && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">{tx("निष्क्रिय", "Inactive")}</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-medium bg-slate-100 text-slate-600 px-2.5 py-0.5 rounded-full">
                    {tx(`${count} कार्यक्रम`, `${count} ${count === 1 ? "program" : "programs"}`)}
                  </span>
                  <div className="min-w-[36px] min-h-[36px] flex items-center justify-center">
                    <ItemMenu actions={actionsFor("dept", d.id, d.archived, d.name)} />
                  </div>
                </div>
              </div>

              {viewKey === key && (
                <dl className="mt-3 grid gap-2 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
                  <div><dt className="helper">{tx("नाम", "Name")}</dt><dd>{d.name}</dd></div>
                  <div><dt className="helper">{tx("कार्यक्रम संख्या", "Programs")}</dt><dd>{count}</dd></div>
                </dl>
              )}

              {edit?.kind === "dept" && edit.id === d.id && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <InlineEdit onSave={() => void saveEdit()} onCancel={() => setEdit(null)} busy={busy}>
                    <input className={FIELD} value={editName} onChange={(e) => setEditName(e.target.value)} />
                  </InlineEdit>
                </div>
              )}

              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                {myProgs.map((p) => {
                  const pKey = `prog:${p.id}`;
                  return (
                    <div key={p.id}>
                      <div className={`flex items-center justify-between gap-3 bg-slate-50 hover:bg-slate-100/80 border border-slate-200/80 rounded-lg px-3.5 py-2.5 transition-colors ${p.archived ? "opacity-60" : ""}`}>
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-slate-800">{pick(p.name, null)}</span>
                          {p.archived && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600">{tx("निष्क्रिय", "Inactive")}</span>}
                        </div>
                        <div className="min-w-[36px] min-h-[36px] flex items-center justify-center shrink-0">
                          <ItemMenu actions={actionsFor("prog", p.id, p.archived, p.name)} />
                        </div>
                      </div>
                      {viewKey === pKey && (
                        <p className="mt-1 px-1 helper">
                          {tx("विभाग", "Department")}: {deptNameEn(d)} · {tx("स्थिति", "Status")}: {p.archived ? tx("निष्क्रिय", "Inactive") : tx("सक्रिय", "Active")}
                        </p>
                      )}
                      {edit?.kind === "prog" && edit.id === p.id && (
                        <div className="mt-2">
                          <InlineEdit onSave={() => void saveEdit()} onCancel={() => setEdit(null)} busy={busy}>
                            <input className={FIELD} value={editName} onChange={(e) => setEditName(e.target.value)} />
                          </InlineEdit>
                        </div>
                      )}
                    </div>
                  );
                })}
                {count === 0 && <EmptyState compact title={tx("कार्यक्रम छैन", "No programs")} hint={tx("माथिको \"नयाँ कार्यक्रम\" फारममा यो विभाग छान्नुहोस् र कार्यक्रमको नाम लेख्नुहोस्।", "Pick this department in the \"New program\" form above and enter the program name.")} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
