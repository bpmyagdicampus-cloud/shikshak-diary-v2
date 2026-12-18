import { useState } from "react";
import { usePersistedModal } from "../../hooks/usePersistedModal";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { downloadExcel, downloadWord, type ExportTable } from "../../lib/exporters";
import { blendedExport } from "../../lib/blendedExport";
import { blendedSchema, fieldErrors } from "../../lib/validators";
import { useBlendedPlans, emptyBlended, type BlendedDraft, type BlendedPlan } from "../../hooks/useBlendedPlans";
import type { UnitRow } from "../../hooks/usePlanning";
import RecordModal from "../common/RecordModal";
import PlanTableDesktop from "./PlanTableDesktop";
import PlanCardMobile from "./PlanCardMobile";
import BlendedForm from "./BlendedForm";
import { PlanViewSummary } from "./PlanViewSummary";
import type { PlanAction, PlanRow } from "./planTypes";

/** Blended lesson plan tab: सूची, थप्ने/सम्पादन/हेर्ने, स्थिति, र निर्यात. */

interface Props {
  csId: string;
  csLabel: string;
  campusName: string;
  units: UnitRow[];
  canApprove: boolean;
  search: string;
}

const isNewForm = (f: { id: string | null }) => f.id === null;

export default function BlendedTab({ csId, csLabel, campusName, units, canApprove, search }: Props) {
  const { tx } = useT();
  const { profile } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const b = useBlendedPlans(csId);
  const [form, setForm] = useState<{ id: string | null; draft: BlendedDraft; startInEdit: boolean } | null>(null);
  usePersistedModal(`plans:blended-form:${csId}`, form, setForm, isNewForm);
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

  const exportList: ExportTable = {
    title: tx("ब्लेन्डेड लर्निङ योजना सूची", "Blended lesson plans"),
    campus: campusName,
    meta: [[tx("कक्षा-विषय", "Class-subject"), csLabel]],
    headers: [tx("मिति", "Date"), tx("पाठ", "Topic"), tx("अवधि", "Duration"), tx("स्थिति", "Status")],
    rows: b.plans.map((p) => [displayDate(p.planDate, datePref), p.title, p.duration || "—", statusLabel(p.status)]),
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="section-title">{tx("ब्लेन्डेड लर्निङ पाठ योजना", "Blended lesson plans")} <span className="helper font-normal num">({b.plans.length})</span></h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!b.plans.length} onClick={() => downloadExcel(exportList, "blended-plans")} className="btn-ghost">Excel</button>
          <button type="button" disabled={!b.plans.length} onClick={() => downloadWord(exportList, "blended-plans")} className="btn-ghost">Word</button>
          <button type="button" onClick={() => open(null, true)} className="btn"><Plus className="h-4 w-4" aria-hidden="true" />{tx("नयाँ ब्लेन्डेड योजना", "New blended plan")}</button>
        </div>
      </div>

      {b.loading && rows.length === 0 && <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}
      {!b.loading && rows.length === 0 && (
        <div className="card py-10 text-center"><p className="card-title">{tx("अहिलेसम्म कुनै ब्लेन्डेड योजना छैन", "No blended lesson plans yet")}</p></div>
      )}
      {rows.length > 0 && (
        <>
          <PlanTableDesktop rows={rows} onOpen={(r) => { const p = b.plans.find((x) => x.id === r.id); if (p) open(p, false); }} />
          <PlanCardMobile rows={rows} onOpen={(r) => { const p = b.plans.find((x) => x.id === r.id); if (p) open(p, false); }} />
        </>
      )}

      {form && (
        <RecordModal
          open
          startInEdit={form.startInEdit}
          title={form.draft.title || tx("नयाँ ब्लेन्डेड योजना", "New blended plan")}
          onClose={() => setForm(null)}
          viewContent={
            form.id ? (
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
            ) : <div />
          }
          editContent={<BlendedForm d={form.draft} set={(nd) => setForm({ ...form, draft: nd })} units={units} errors={errs} />}
          canEdit={!form.id || b.plans.find((p) => p.id === form.id)?.status === "draft"}
          onSave={save}
          onCancel={() => setForm(null)}
          exportTable={form.id ? blendedExport({ ...toDraftToPlan(form.draft), id: form.id, classSubjectId: csId }, ctx({ ...toDraftToPlan(form.draft), id: form.id, classSubjectId: csId })) : undefined}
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
