import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import PlanField from "../plans/PlanField";
import FieldError from "../common/FieldError";
import type { ClassLite, SectionLite, StudentDraft } from "./studentTypes";

/** विद्यार्थी थप्ने/सम्पादन फारम (RecordModal भित्र). थप्दा कक्षा/सेक्सन पनि छान्छ. */

interface Props {
  open: boolean;
  mode: "add" | "edit";
  draft: StudentDraft;
  onDraft: (d: StudentDraft) => void;
  classes: ClassLite[];
  sections: SectionLite[];
  saving: boolean;
  errors?: Record<string, string>;
  onSave: () => Promise<boolean>;
  onClose: () => void;
}

const INPUT = "field text-base md:text-sm";

export default function StudentFormModal({ open, mode, draft, onDraft, classes, sections, onSave, onClose, errors = {} }: Props) {
  const { tx } = useT();
  if (!open) return null;
  const secOpts = sections.filter((s) => s.class_id === draft.classId);
  const set = (patch: Partial<StudentDraft>) => onDraft({ ...draft, ...patch });

  const fields = (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <PlanField label={tx("पूरा नाम *", "Full name *")}>
          <input className={INPUT} value={draft.name} aria-invalid={!!errors.name} onChange={(e) => set({ name: e.target.value })} />
          <FieldError code={errors.name} />
        </PlanField>
      </div>
      <PlanField label={tx("रोल नं", "Roll no")}>
        <input className={INPUT} value={draft.roll} onChange={(e) => set({ roll: e.target.value })} />
        <FieldError code={errors.roll} />
      </PlanField>
      <PlanField label={tx("फोन", "Phone")}>
        <input className={INPUT} inputMode="tel" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
        <FieldError code={errors.phone} />
      </PlanField>
      <div className="sm:col-span-2">
        <PlanField label={tx("ठेगाना", "Address")}>
          <input className={INPUT} value={draft.address} onChange={(e) => set({ address: e.target.value })} />
        </PlanField>
      </div>
      <PlanField label={tx("अभिभावकको नाम", "Guardian name")}>
        <input className={INPUT} value={draft.guardianName} onChange={(e) => set({ guardianName: e.target.value })} />
      </PlanField>
      <PlanField label={tx("अभिभावकको फोन", "Guardian phone")}>
        <input className={INPUT} inputMode="tel" value={draft.guardianPhone} onChange={(e) => set({ guardianPhone: e.target.value })} />
        <FieldError code={errors.guardianPhone} />
      </PlanField>
      {mode === "add" && (
        <>
          <PlanField label={tx("कक्षा", "Class")}>
            <select className={INPUT} value={draft.classId} onChange={(e) => set({ classId: e.target.value, sectionId: "" })}>
              <option value="">{tx("कक्षा छान्नुहोस्", "Select class")}</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </PlanField>
          <PlanField label={tx("सेक्सन (वैकल्पिक)", "Section (optional)")}>
            <select className={INPUT} value={draft.sectionId} disabled={!draft.classId} onChange={(e) => set({ sectionId: e.target.value })}>
              <option value="">{tx("सेक्सन छान्नुहोस्", "Select section")}</option>
              {secOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </PlanField>
        </>
      )}
      <label className="flex min-h-[44px] items-center gap-2.5 text-sm text-slate-700 sm:col-span-2">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand-ring" checked={draft.loginRequested} onChange={(e) => set({ loginRequested: e.target.checked })} />
        {tx("लगइन माग गरिएको (यो विद्यार्थीलाई लगइन दिने)", "Login requested (give this student a login)")}
      </label>
    </div>
  );

  return (
    <RecordModal
      open
      startInEdit
      title={mode === "add" ? tx("नयाँ विद्यार्थी", "New student") : tx("विद्यार्थी सम्पादन", "Edit student")}
      onClose={onClose}
      viewContent={<div />}
      editContent={fields}
      onSave={onSave}
      onCancel={onClose}
    />
  );
}
