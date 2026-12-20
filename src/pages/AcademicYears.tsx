import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, CheckCircle2, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { bsToAdIso, displayDate, academicYearName } from "../lib/dates";
import { usePersistedModal } from "../hooks/usePersistedModal";
import EmptyState from "../components/common/EmptyState";
import ItemMenu, { ArchivedToggle, type ItemAction } from "../components/ItemMenu";

interface YearRow {
  id: string;
  name: string;
  calendar_system: "bs" | "ad";
  start_date: string;
  end_date: string;
  is_active: boolean;
  archived: boolean;
}

interface RawYear {
  id: string;
  name: string;
  calendar_system: "bs" | "ad";
  start_date: string;
  end_date: string;
  is_active: boolean;
  archived_at: string | null;
}

type ModalState =
  | { mode: "new"; system: "bs" | "ad"; bsYear: number; adStart: string; adEnd: string }
  | { mode: "edit"; id: string; name: string };

function dayBefore(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export default function AcademicYears() {
  const { tx } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const [years, setYears] = useState<YearRow[]>([]);
  const [startMonth, setStartMonth] = useState(4);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [busy, setBusy] = useState(false);

  const [modal, setModal] = useState<ModalState | null>(null);
  const isNewModal = useCallback((m: ModalState) => m.mode === "new", []);
  usePersistedModal<ModalState>("setup_year_modal", modal, setModal, isNewModal);

  const refresh = useCallback(async () => {
    if (!orgId) {
      setYears([]);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const [org, yr] = await Promise.all([
        supabase.from("organizations").select("academic_year_start_month").eq("id", orgId).maybeSingle(),
        supabase
          .from("academic_years")
          .select("id,name,calendar_system,start_date,end_date,is_active,archived_at")
          .eq("org_id", orgId)
          .order("start_date", { ascending: false }),
      ]);
      if (org.error) throw new Error(org.error.message);
      if (yr.error) throw new Error(yr.error.message);
      const om = (org.data as { academic_year_start_month: number } | null)?.academic_year_start_month;
      if (om) setStartMonth(om);
      setYears(
        asRows<RawYear>(yr.data).map((y) => ({
          id: y.id,
          name: y.name,
          calendar_system: y.calendar_system,
          start_date: y.start_date,
          end_date: y.end_date,
          is_active: y.is_active,
          archived: y.archived_at !== null,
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

  const handleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modal || !orgId) return;

    if (modal.mode === "new") {
      let name: string;
      let start: string;
      let end: string;
      if (modal.system === "bs") {
        start = bsToAdIso(modal.bsYear, startMonth, 1);
        end = dayBefore(bsToAdIso(modal.bsYear + 1, startMonth, 1));
        name = academicYearName(modal.bsYear);
      } else {
        if (!DATE_RE.test(modal.adStart) || !DATE_RE.test(modal.adEnd)) {
          toast.error(tx("AD मिति YYYY-MM-DD ढाँचामा लेख्नुहोस्।", "Enter AD dates as YYYY-MM-DD."));
          return;
        }
        start = modal.adStart;
        end = modal.adEnd;
        name = `${modal.adStart.slice(0, 4)}/${modal.adEnd.slice(2, 4)}`;
      }
      if (end <= start) {
        toast.error(tx("अन्त्य मिति सुरु मितिभन्दा पछि हुनुपर्छ।", "End date must be after start date."));
        return;
      }

      setBusy(true);
      const makeActive = years.every((y) => y.archived || !y.is_active);
      const ok = await writeOp(
        () =>
          supabase.from("academic_years").insert({
            org_id: orgId,
            name,
            calendar_system: modal.system,
            start_date: start,
            end_date: end,
            is_active: makeActive,
          }),
        tx("शैक्षिक वर्ष थपियो", "Academic year added")
      );
      setBusy(false);
      if (ok) {
        setModal(null);
        await refresh();
      }
    } else {
      if (!modal.name.trim()) return;
      setBusy(true);
      const ok = await writeOp(
        () => supabase.from("academic_years").update({ name: modal.name.trim() }).eq("id", modal.id),
        tx("सेभ भयो", "Saved")
      );
      setBusy(false);
      if (ok) {
        setModal(null);
        await refresh();
      }
    }
  };

  const activate = async (y: YearRow) => {
    if (!orgId) return;
    setBusy(true);
    const { error: offErr } = await supabase.from("academic_years").update({ is_active: false }).eq("org_id", orgId);
    if (offErr) {
      toast.error(offErr.message);
    } else {
      await writeOp(
        () => supabase.from("academic_years").update({ is_active: true, archived_at: null }).eq("id", y.id),
        tx("सक्रिय गरियो", "Activated")
      );
    }
    setBusy(false);
    await refresh();
  };

  const deactivate = async (y: YearRow) => {
    setBusy(true);
    await writeOp(
      () => supabase.from("academic_years").update({ is_active: false, archived_at: new Date().toISOString() }).eq("id", y.id),
      tx("निष्क्रिय गरियो", "Deactivated")
    );
    setBusy(false);
    await refresh();
  };

  const remove = async (y: YearRow) => {
    if (!confirm(tx("यो शैक्षिक वर्ष स्थायी रूपमा मेटाउने?", "Permanently delete this academic year?"))) return;
    setBusy(true);
    await writeOp(() => supabase.from("academic_years").delete().eq("id", y.id), tx("मेटियो", "Deleted"));
    setBusy(false);
    await refresh();
  };

  const actionsFor = (y: YearRow): ItemAction[] => [
    { label: tx("सम्पादन", "Edit"), onClick: () => setModal({ mode: "edit", id: y.id, name: y.name }) },
    ...(y.is_active ? [] : [{ label: tx("सक्रिय बनाउनुहोस्", "Make active"), onClick: () => void activate(y) }]),
    ...(y.archived ? [] : [{ label: tx("निष्क्रिय गर्नुहोस्", "Deactivate"), onClick: () => void deactivate(y) }]),
    { label: tx("मेटाउनुहोस्", "Delete"), onClick: () => void remove(y), danger: true },
  ];

  const visible = years.filter((y) => showArchived || !y.archived);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("शैक्षिक वर्ष", "Academic Years")}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {tx("सक्रिय शैक्षिक वर्ष र मिति प्रणाली व्यवस्थापन गर्नुहोस्। सम्पादन गर्न डबल-क्लिक गर्नुहोस्।", "Manage academic years and calendar systems. Double-click any item to edit.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ArchivedToggle value={showArchived} onChange={setShowArchived} />
          {orgId && (
            <button
              type="button"
              onClick={() => setModal({ mode: "new", system: "bs", bsYear: 2083, adStart: "", adEnd: "" })}
              className="btn inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tx("नयाँ शैक्षिक वर्ष", "Add Academic Year")}
            </button>
          )}
        </div>
      </div>

      {!orgId && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}
      {loading && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("लोड हुँदैछ…", "Loading…")}</p>}
      {loadError && <p className="text-sm text-rose-600 dark:text-rose-400">{loadError}</p>}

      {!loading && orgId && visible.length === 0 && (
        <EmptyState
          title={tx("कुनै शैक्षिक वर्ष छैन।", "No academic years yet.")}
          hint={tx("माथिको \"नयाँ शैक्षिक वर्ष\" बटनमा थिचेर वर्ष थप्नुहोस्।", "Click \"Add Academic Year\" above to create one.")}
        />
      )}

      {/* List */}
      <div className="space-y-3">
        {visible.map((y) => (
          <div
            key={y.id}
            onDoubleClick={() => setModal({ mode: "edit", id: y.id, name: y.name })}
            title={tx("सम्पादन गर्न डबल-क्लिक गर्नुहोस्", "Double-click to edit")}
            className={`cursor-pointer rounded-xl border bg-white p-4 shadow-sm transition-all hover:shadow-md dark:bg-slate-900 sm:p-5 ${
              y.is_active
                ? "border-emerald-300 ring-1 ring-emerald-200 dark:border-emerald-700 dark:ring-emerald-800/60"
                : "border-slate-200 hover:border-indigo-300 dark:border-slate-700 dark:hover:border-indigo-500/60"
            } ${y.archived ? "opacity-60" : ""}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{y.name}</h3>
                  <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {y.calendar_system.toUpperCase()}
                  </span>
                  {y.is_active && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {tx("सक्रिय", "Active")}
                    </span>
                  )}
                  {y.archived && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                      {tx("निष्क्रिय", "Inactive")}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 num">
                  {displayDate(y.start_date, datePref)} — {displayDate(y.end_date, datePref)}
                </p>
              </div>
              <div onDoubleClick={(e) => e.stopPropagation()} className="shrink-0">
                <ItemMenu actions={actionsFor(y)} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal (Persisted for new entries) */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
              <div>
                <h2 className="text-base font-bold">
                  {modal.mode === "new" ? tx("नयाँ शैक्षिक वर्ष थप्नुहोस्", "Add Academic Year") : tx("शैक्षिक वर्ष सम्पादन", "Edit Academic Year")}
                </h2>
                {modal.mode === "new" && (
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
              {modal.mode === "new" ? (
                <>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={modal.system === "bs" ? "btn flex-1" : "btn-ghost flex-1"}
                      onClick={() => setModal({ ...modal, system: "bs" })}
                    >
                      {tx("विक्रम संवत (BS)", "Bikram Sambat (BS)")}
                    </button>
                    <button
                      type="button"
                      className={modal.system === "ad" ? "btn flex-1" : "btn-ghost flex-1"}
                      onClick={() => setModal({ ...modal, system: "ad" })}
                    >
                      {tx("ग्रेगोरियन (AD)", "Gregorian (AD)")}
                    </button>
                  </div>

                  {modal.system === "bs" ? (
                    <label className="block text-sm">
                      <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {tx("BS वर्ष (जस्तै 2083) *", "BS year (e.g. 2083) *")}
                      </span>
                      <input
                        className="field text-sm"
                        type="number"
                        min={2000}
                        max={2099}
                        required
                        autoFocus
                        value={modal.bsYear}
                        onChange={(e) => setModal({ ...modal, bsYear: Number(e.target.value) })}
                      />
                      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                        {tx("सुरु महिना", "Start month")}: {startMonth}/1
                      </span>
                    </label>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {tx("सुरु मिति (AD) *", "Start date (AD) *")}
                        </span>
                        <input
                          className="field text-sm"
                          type="date"
                          required
                          value={modal.adStart}
                          onChange={(e) => setModal({ ...modal, adStart: e.target.value })}
                        />
                      </label>
                      <label className="block text-sm">
                        <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {tx("अन्त्य मिति (AD) *", "End date (AD) *")}
                        </span>
                        <input
                          className="field text-sm"
                          type="date"
                          required
                          value={modal.adEnd}
                          onChange={(e) => setModal({ ...modal, adEnd: e.target.value })}
                        />
                      </label>
                    </div>
                  )}
                </>
              ) : (
                <label className="block text-sm">
                  <span className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {tx("शैक्षिक वर्षको नाम *", "Academic year name *")}
                  </span>
                  <input
                    className="field text-sm"
                    required
                    autoFocus
                    value={modal.name}
                    onChange={(e) => setModal({ ...modal, name: e.target.value })}
                  />
                </label>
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
