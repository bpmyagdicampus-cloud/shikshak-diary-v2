import { useState } from "react";
import { usePersistedModal } from "../../hooks/usePersistedModal";
import { toast } from "sonner";
import { CalendarDays, Plus, Save, X } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { blendedExport } from "../../lib/blendedExport";
import { blendedSchema, fieldErrors } from "../../lib/validators";
import { useBlendedPlans, emptyBlended, type BlendedDraft, type BlendedPlan } from "../../hooks/useBlendedPlans";
import type { UnitRow } from "../../hooks/usePlanning";
import type { CalItem } from "../../hooks/useAcademicCalendar";
import RecordModal from "../common/RecordModal";
import PlanTableDesktop from "./PlanTableDesktop";
import PlanCardMobile from "./PlanCardMobile";
import BlendedForm from "./BlendedForm";
import CompactCalendarPanel from "./CompactCalendarPanel";
import PlanStatusBadge from "./PlanStatusBadge";
import { PlanViewSummary } from "./PlanViewSummary";
import type { PlanAction, PlanRow } from "./planTypes";

/** Blended lesson plan tab: View-only export, side-by-side Academic Calendar toggle, persisted draft, and horizontal table below form. */

interface Props {
  csId: string;
  csLabel: string;
  campusName: string;
  units: UnitRow[];
  calendarItems: CalItem[];
  calendarState: "idle" | "loading" | "none" | "ready";
  canApprove: boolean;
  search: string;
}

const isNewForm = (f: { id: string | null }) => f.id === null;

export default function BlendedTab({ csId, csLabel, campusName, units, calendarItems, calendarState, canApprove, search }: Props) {
  const { tx } = useT();
  const { profile } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const b = useBlendedPlans(csId);
  const [form, setForm] = useState<{ id: string | null; draft: BlendedDraft; startInEdit: boolean } | null>(null);
  usePersistedModal(`plans:blended-form:${csId}`, form, setForm, isNewForm);
  const [showCalSide, setShowCalSide] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const statusLabel = (s: BlendedPlan["status"]) => ({ draft: tx("मस्यौदा", "Draft"), submitted: tx("पेश गरिएको", "Submitted"), approved: tx("स्वीकृत", "Approved") })[s];
  const ctx = (p: BlendedPlan) => ({
    tx, campusName, csLabel, datePref, teacherName: profile?.full_name || profile?.email || "", deptHeadName: "", chiefName: "", statusLabel: statusLabel(p.status),
  });

  const toDraft = (p: BlendedPlan): BlendedDraft => {
    const { id: _i, status: _s, classSubjectId: _c, ...rest } = p;
    return rest;
  };

  const open = (p: BlendedPlan | null, edit: boolean) =>
    setForm({ id: p?.id ?? null, draft: p ? toDraft(p) : emptyBlended(), startInEdit: edit || !p });

  const save = async (): Promise<boolean> => {
    if (!form) return false;
    const parsed = blendedSchema.safeParse({ title: form.draft.title, planDate: form.draft.planDate });
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setErrs(found);
    if (Object.keys(found).length) return false;
    setBusy(true);
    const err = await b.save(form.draft, form.id);
    setBusy(false);
    if (err) { toast.error(err); return false; }
    toast.success(tx("सेभ भयो", "Saved"));
    setForm(null);
    return true;
  };

  const run = async (op: () => Promise<string | null>, ok: string) => {
    const err = await op();
    if (err) toast.error(err); else toast.success(ok);
  };

  const actionsFor = (p: BlendedPlan): PlanAction[] => {
    const acts: PlanAction[] = [{ key: "view", label: tx("हेर्नुहोस्", "View"), onClick: () => open(p, false) }];
    if (p.status === "draft") {
      acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => open(p, true) });
      acts.push({ key: "submit", label: tx("पेश गर्नुहोस्", "Submit"), onClick: () => void run(() => b.setStatus(p.id, "submitted"), tx("पेश गरियो", "Submitted")) });
      acts.push({ key: "delete", label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void run(() => b.remove(p.id), tx("मेटियो", "Deleted")) });
    }
    if (p.status === "submitted" && canApprove) {
      acts.push({ key: "approve", label: tx("स्वीकृत गर्नुहोस्", "Approve"), onClick: () => void run(() => b.setStatus(p.id, "approved"), tx("स्वीकृत भयो", "Approved")) });
    }
    return acts;
  };

  const q = search.trim().toLowerCase();
  const rows: PlanRow[] = b.plans
    .filter((p) => !q || p.title.toLowerCase().includes(q))
    .map((p) => ({ id: p.id, kind: "lesson" as const, title: p.title, dateLabel: displayDate(p.planDate, datePref), lh: 0, status: p.status, actions: actionsFor(p) }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">
          {tx("ब्लेन्डेड लर्निङ पाठ योजना", "Blended lesson plans")} <span className="helper font-normal num">({b.plans.length})</span>
        </h2>
        <button type="button" onClick={() => open(null, true)} className="btn inline-flex items-center gap-1.5">
          <Plus className="h-4 w-4" aria-hidden="true" />
          {tx("नयाँ ब्लेन्डेड योजना", "New blended plan")}
        </button>
      </div>

      {/* Persisted Attractive Entry Form (stays open until Save or Cancel) */}
      {form && form.startInEdit && (
        <div className="overflow-hidden rounded-2xl border-2 border-indigo-200 bg-white shadow-lg dark:border-indigo-500/40 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
            <div>
              <h3 className="text-base font-bold">
                {form.id ? tx("ब्लेन्डेड योजना सम्पादन", "Edit Blended Plan") : tx("नयाँ ब्लेन्डेड योजना भर्नुहोस्", "New Blended Lesson Plan")}
              </h3>
              <p className="text-xs text-indigo-100">{csLabel}</p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25">
                <input
                  type="checkbox"
                  checked={showCalSide}
                  onChange={(e) => setShowCalSide(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/50 text-indigo-600"
                />
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("शैक्षिक क्यालेन्डर हेर्नुहोस्", "View Academic Calendar")}
              </label>
              <button type="button" onClick={() => setForm(null)} className="rounded-lg p-1 text-white/85 hover:bg-white/15 hover:text-white" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className={`grid gap-5 p-5 ${showCalSide ? "lg:grid-cols-3" : "grid-cols-1"}`}>
            <div className={showCalSide ? "lg:col-span-2" : ""}>
              <BlendedForm d={form.draft} set={(nd) => setForm({ ...form, draft: nd })} units={units} errors={errs} />
            </div>
            {showCalSide && <CompactCalendarPanel items={calendarItems} state={calendarState} datePref={datePref} />}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/50">
            <button type="button" className="btn-ghost" onClick={() => setForm(null)} disabled={busy}>
              {tx("रद्द", "Cancel")}
            </button>
            <button type="button" className="btn inline-flex items-center gap-1.5" onClick={() => void save()} disabled={busy}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {busy ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save")}
            </button>
          </div>
        </div>
      )}

      {/* Horizontal Table of Filled Blended Plans */}
      {b.loading && rows.length === 0 && <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}
      {!b.loading && rows.length === 0 && (
        <div className="card py-10 text-center"><p className="card-title">{tx("अहिलेसम्म कुनै ब्लेन्डेड योजना छैन", "No blended lesson plans yet")}</p></div>
      )}
      {rows.length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 md:block">
            <table className="tbl text-sm">
              <thead>
                <tr>
                  <th>{tx("मिति", "Date")}</th>
                  <th>{tx("शीर्षक", "Title")}</th>
                  <th>{tx("अवधि", "Duration")}</th>
                  <th>{tx("सिकाइ परिणाम", "Learning Outcomes")}</th>
                  <th>{tx("मूल्याङ्कन", "Assessment")}</th>
                  <th>{tx("स्थिति", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {b.plans
                  .filter((p) => !q || p.title.toLowerCase().includes(q))
                  .map((p) => (
                    <tr key={p.id} onDoubleClick={() => open(p, false)} className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/60" title={tx("हेर्न डबल-क्लिक गर्नुहोस्", "Double-click to view")}>
                      <td className="num whitespace-nowrap">{displayDate(p.planDate, datePref)}</td>
                      <td className="font-semibold text-slate-900 dark:text-slate-100">{p.title}</td>
                      <td className="whitespace-nowrap">{p.duration || "—"}</td>
                      <td className="max-w-xs truncate text-xs text-slate-600 dark:text-slate-400">{p.outcomes || "—"}</td>
                      <td className="max-w-xs truncate text-xs text-slate-600 dark:text-slate-400">{p.assessment || "—"}</td>
                      <td><PlanStatusBadge status={p.status} /></td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <PlanTableDesktop rows={rows} onOpen={(r) => { const p = b.plans.find((x) => x.id === r.id); if (p) open(p, false); }} />
          <PlanCardMobile rows={rows} onOpen={(r) => { const p = b.plans.find((x) => x.id === r.id); if (p) open(p, false); }} />
        </>
      )}

      {/* View Modal (Print / Word / Excel only inside View) */}
      {form && !form.startInEdit && form.id && (
        <RecordModal
          open
          startInEdit={false}
          title={form.draft.title || tx("ब्लेन्डेड योजना", "Blended plan")}
          onClose={() => setForm(null)}
          viewContent={
            <PlanViewSummary
              rows={[
                [tx("मिति", "Date"), displayDate(form.draft.planDate, datePref)],
                [tx("अवधि", "Duration"), form.draft.duration || "—"],
                [tx("सिकाइ परिणाम", "Learning outcomes"), form.draft.outcomes || "—"],
                [tx("कक्षा पूर्व", "Pre-class"), form.draft.preTeacher || "—"],
                [tx("कक्षा भित्र", "Face-to-face"), form.draft.steps.map((s) => `${s.time}: ${s.teacher}`).join("\n") || "—"],
                [tx("कक्षा पछि", "Post-class"), form.draft.postTeacher || "—"],
                [tx("मूल्याङ्कन", "Assessment"), form.draft.assessment || "—"],
                [tx("पृष्ठपोषण", "Feedback"), form.draft.reflectionGood || "—"],
              ]}
            />
          }
          canEdit={b.plans.find((p) => p.id === form.id)?.status === "draft"}
          editContent={<BlendedForm d={form.draft} set={(nd) => setForm({ ...form, draft: nd })} units={units} errors={errs} />}
          onSave={save}
          onCancel={() => setForm(null)}
          exportTable={blendedExport({ ...toDraftToPlan(form.draft), id: form.id, classSubjectId: csId }, ctx({ ...toDraftToPlan(form.draft), id: form.id, classSubjectId: csId }))}
          exportName={`blended-${form.draft.planDate}`}
        />
      )}

      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white md:bottom-6">{tx("सेभ हुँदैछ…", "Saving…")}</div>}
    </section>
  );
}

function toDraftToPlan(d: BlendedDraft): BlendedPlan {
  return { ...d, id: "", classSubjectId: "", status: "draft" };
}
