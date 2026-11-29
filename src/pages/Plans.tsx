import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { useCalendarSummary } from "../hooks/useCalendarSummary";
import {
  useMyClassSubjectsForPlan,
  usePlanning,
  type LessonDraft,
  type LessonRow,
  type PlanStatus,
  type UnitDraft,
  type UnitRow,
} from "../hooks/usePlanning";
import BsDateInput from "../components/common/BsDateInput";
import RecordModal from "../components/common/RecordModal";
import ItemMenu, { type ItemAction } from "../components/ItemMenu";
import { printOrPdf, type ExportTable } from "../lib/exporters";

/** शिक्षण योजना: एकाइ, दैनिक पाठ, र स्वीकृति — एउटै व्यवस्थित लेआउटमा */

type Tab = "units" | "lessons" | "approve";

const emptyUnit = (next: number): UnitDraft => ({
  unitNo: next, title: "", topics: "", plannedLh: 0, startDate: "", endDate: "", methods: "", materials: "", assessment: "",
});
const emptyLesson = (): LessonDraft => ({
  unitId: "", planDate: "", lh: 1, title: "", objectives: "", steps: "", resources: "", assessment: "",
});

interface PendingUnit { id: string; title: string; unit_no: number }

/* समान spacing र कार्ड शैली */
const CARD = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const LABEL = "mb-1 block text-sm font-medium text-slate-700";
const SECTION_TITLE = "text-lg font-semibold text-slate-900";
const CHIP = "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium";

export default function Plans() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const mine = useMyClassSubjectsForPlan();
  const cal = useCalendarSummary();

  const [tab, setTab] = useState<Tab>("units");
  const [csId, setCsId] = useState("");
  const plan = usePlanning(csId || null);
  const selected = mine.items.find((x) => x.id === csId) ?? null;
  const canApprove = can.campusAdmin || can.deptHead;
  const [pending, setPending] = useState<PendingUnit[]>([]);

  // modal states
  const [unitModal, setUnitModal] = useState<{ id: string | null; draft: UnitDraft; startInEdit: boolean } | null>(null);
  const [lessonModal, setLessonModal] = useState<{ id: string | null; draft: LessonDraft; startInEdit: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!orgId || !canApprove) return setPending([]);
    supabase
      .from("course_units")
      .select("id,title,unit_no")
      .eq("org_id", orgId)
      .eq("status", "submitted")
      .then(({ data, error }) => {
        if (error) toast.error(error.message);
        else setPending(asRows<PendingUnit>(data));
      });
  }, [orgId, canApprove, plan.units]);

  const statusText = (s: PlanStatus) =>
    ({ draft: tx("मस्यौदा", "Draft"), submitted: tx("स्वीकृति बाँकी", "Awaiting approval"), approved: tx("स्वीकृत", "Approved") } as Record<PlanStatus, string>)[s];
  const statusCls = (s: PlanStatus) =>
    s === "approved" ? "bg-emerald-100 text-emerald-800" : s === "submitted" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-700";

  const csLabel = (id: string) => {
    const c = mine.items.find((x) => x.id === id);
    return c ? `${pick(c.classNameNe, c.classNameEn)} · ${pick(c.subjectNameNe, c.subjectNameEn)}` : "—";
  };

  const run = async (op: () => Promise<string | null>, ok: string): Promise<boolean> => {
    setBusy(true);
    const err = await op();
    setBusy(false);
    if (err) {
      toast.error(err);
      return false;
    }
    toast.success(ok);
    return true;
  };

  const errText = (key: string): string =>
    ({
      select_class: tx("कक्षा-विषय छनोट गर्नुहोस्।", "Select a class-subject."),
      title_required: tx("शीर्षक आवश्यक छ।", "Title is required."),
      bad_lh: tx("LH सही हुनुपर्छ।", "LH is not valid."),
      bad_dates: tx("अन्त्य मिति सुरु मितिभन्दा पछि हुनुपर्छ।", "End date must be after start date."),
      bad_date: tx("मिति आवश्यक छ।", "Date is required."),
    } as Record<string, string>)[key] ?? key;

  /* ---- एकाइ ---- */
  const openUnit = (u: UnitRow, edit: boolean) =>
    setUnitModal({
      id: u.id,
      startInEdit: edit,
      draft: { unitNo: u.unitNo, title: u.title, topics: u.topics, plannedLh: u.plannedLh, startDate: u.startDate ?? "", endDate: u.endDate ?? "", methods: u.methods, materials: u.materials, assessment: u.assessment },
    });
  const openLesson = (l: LessonRow, edit: boolean) =>
    setLessonModal({
      id: l.id,
      startInEdit: edit,
      draft: { unitId: l.unitId ?? "", planDate: l.planDate, lh: l.lh, title: l.title, objectives: l.objectives, steps: l.steps.join("\n"), resources: l.resources, assessment: l.assessment },
    });
  const unitExport = (u: UnitDraft, status: PlanStatus): ExportTable => ({
    title: tx("एकाइ योजना", "Unit plan"),
    campus: campusName,
    meta: [
      [tx("कक्षा-विषय", "Class-subject"), csLabel(csId)],
      [tx("शैक्षिक वर्ष", "Academic year"), cal.yearName ?? "—"],
      [tx("एकाइ नं", "Unit no."), String(u.unitNo)],
      [tx("एकाइको नाम", "Unit name"), u.title],
      [tx("योजना LH", "Planned LH"), String(u.plannedLh)],
      [tx("सुरु मिति", "From"), u.startDate ? displayDate(u.startDate, datePref) : "—"],
      [tx("अन्त्य मिति", "To"), u.endDate ? displayDate(u.endDate, datePref) : "—"],
      [tx("स्थिति", "Status"), statusText(status)],
    ],
    headers: [tx("विषय", "Item"), tx("विवरण", "Details")],
    rows: [
      [tx("मुख्य विषयवस्तु", "Main topics"), u.topics || "—"],
      [tx("शिक्षण विधि", "Teaching methods"), u.methods || "—"],
      [tx("सामग्री", "Materials"), u.materials || "—"],
      [tx("मूल्याङ्कन", "Assessment"), u.assessment || "—"],
    ],
    footer: tx("हस्ताक्षर: शिक्षक ____________   विभाग प्रमुख ____________", "Signature: Teacher ____________   Department head ____________"),
  });

  const unitActions = (u: UnitRow): ItemAction[] => {
    const acts: ItemAction[] = [{ label: tx("हेर्नुहोस्", "View"), onClick: () => openUnit(u, false) }];
    if (u.status === "draft") {
      acts.push({
        label: tx("सम्पादन", "Edit"),
        onClick: () => openUnit(u, true),
      });
      acts.push({ label: tx("स्वीकृतिका लागि पठाउनुहोस्", "Submit for approval"), onClick: () => void run(() => plan.setStatus("course_units", u.id, "submitted"), tx("पठाइयो", "Submitted")) });
      acts.push({ label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void run(() => plan.remove("course_units", u.id), tx("मेटियो", "Deleted")) });
    }
    if (u.status === "submitted" && canApprove) {
      acts.push({ label: tx("स्वीकृत गर्नुहोस्", "Approve"), onClick: () => void run(() => plan.setStatus("course_units", u.id, "approved"), tx("स्वीकृत भयो", "Approved")) });
    }
    return acts;
  };

  const saveUnitModal = async (): Promise<boolean> => {
    if (!unitModal) return false;
    const err = await plan.saveUnit(unitModal.draft, unitModal.id);
    if (err) {
      toast.error(errText(err));
      return false;
    }
    toast.success(tx("सेभ भयो", "Saved"));
    setUnitModal(null);
    return true;
  };

  /* ---- पाठ योजना ---- */
  const lessonExport = (l: LessonDraft, status: PlanStatus, steps: string[]): ExportTable => ({
    title: tx("दैनिक पाठ योजना", "Daily lesson plan"),
    campus: campusName,
    meta: [
      [tx("कक्षा-विषय", "Class-subject"), csLabel(csId)],
      [tx("मिति", "Date"), displayDate(l.planDate, datePref)],
      [tx("पाठको शीर्षक", "Lesson title"), l.title],
      [tx("LH", "LH"), String(l.lh)],
      [tx("स्थिति", "Status"), statusText(status)],
    ],
    headers: [tx("चरण", "Step"), tx("विवरण", "Details")],
    rows: [
      [tx("उद्देश्य", "Objectives"), l.objectives || "—"],
      ...steps.map((x, i): (string | number)[] => [`${i + 1}`, x]),
      [tx("सामग्री", "Resources"), l.resources || "—"],
      [tx("मूल्याङ्कन", "Assessment"), l.assessment || "—"],
    ],
  });

  const lessonActions = (l: LessonRow): ItemAction[] => {
    const acts: ItemAction[] = [{ label: tx("हेर्नुहोस्", "View"), onClick: () => openLesson(l, false) }];
    if (l.status === "draft") {
      acts.push({
        label: tx("सम्पादन", "Edit"),
        onClick: () => openLesson(l, true),
      });
      acts.push({ label: tx("स्वीकृतिका लागि पठाउनुहोस्", "Submit for approval"), onClick: () => void run(() => plan.setStatus("lesson_plans", l.id, "submitted"), tx("पठाइयो", "Submitted")) });
      acts.push({ label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void run(() => plan.remove("lesson_plans", l.id), tx("मेटियो", "Deleted")) });
    }
    if (l.status === "submitted" && canApprove) {
      acts.push({ label: tx("स्वीकृत गर्नुहोस्", "Approve"), onClick: () => void run(() => plan.setStatus("lesson_plans", l.id, "approved"), tx("स्वीकृत भयो", "Approved")) });
    }
    return acts;
  };

  const saveLessonModal = async (): Promise<boolean> => {
    if (!lessonModal) return false;
    const err = await plan.saveLesson(lessonModal.draft, lessonModal.id);
    if (err) {
      toast.error(errText(err));
      return false;
    }
    toast.success(tx("सेभ भयो", "Saved"));
    setLessonModal(null);
    return true;
  };

  /* ---- UI ---- */

  const unitForm = (d: UnitDraft, set: (nd: UnitDraft) => void) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label={tx("एकाइको नाम *", "Unit name *")}>
          <input className="field" value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={tx("मुख्य विषयवस्तु", "Main topics")}>
          <textarea className="field min-h-20" value={d.topics} onChange={(e) => set({ ...d, topics: e.target.value })} />
        </Field>
      </div>
      <Field label={tx("पढाउने घण्टा (LH)", "Lecture hours (LH)")}>
        <input className="field" type="number" min={0} step={0.5} value={d.plannedLh} onChange={(e) => set({ ...d, plannedLh: Number(e.target.value) })} />
      </Field>
      <div />
      <BsDateInput label={tx("सुरु मिति", "From")} value={d.startDate} onChange={(iso) => set({ ...d, startDate: iso })} />
      <BsDateInput label={tx("अन्त्य मिति", "To")} value={d.endDate} onChange={(iso) => set({ ...d, endDate: iso })} />
      <div className="sm:col-span-2">
        <Field label={tx("शिक्षण विधि", "Teaching methods")}>
          <textarea className="field min-h-16" value={d.methods} onChange={(e) => set({ ...d, methods: e.target.value })} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={tx("सामग्री", "Materials")}>
          <textarea className="field min-h-16" value={d.materials} onChange={(e) => set({ ...d, materials: e.target.value })} />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label={tx("मूल्याङ्कन", "Assessment")}>
          <textarea className="field min-h-16" value={d.assessment} onChange={(e) => set({ ...d, assessment: e.target.value })} />
        </Field>
      </div>
    </div>
  );

  const lessonForm = (d: LessonDraft, set: (nd: LessonDraft) => void, units: UnitRow[]) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={tx("एकाइ (वैकल्पिक)", "Unit (optional)")}>
        <select className="field" value={d.unitId} onChange={(e) => set({ ...d, unitId: e.target.value })}>
          <option value="">{tx("छान्नुहोस्", "Select")}</option>
          {units.map((u) => <option key={u.id} value={u.id}>{`${u.unitNo}: ${u.title}`}</option>)}
        </select>
      </Field>
      <BsDateInput label={tx("मिति", "Date")} value={d.planDate} onChange={(iso) => set({ ...d, planDate: iso })} />
      <div className="sm:col-span-2">
        <Field label={tx("पाठको शीर्षक *", "Lesson title *")}>
          <input className="field" value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
        </Field>
      </div>
      <Field label="LH">
        <input className="field" type="number" min={0.5} max={12} step={0.5} value={d.lh} onChange={(e) => set({ ...d, lh: Number(e.target.value) })} />
      </Field>
      <Field label={tx("उद्देश्य", "Objectives")}>
        <textarea className="field min-h-16" value={d.objectives} onChange={(e) => set({ ...d, objectives: e.target.value })} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={tx("चरणहरू (प्रत्येक लाइनमा एउटा)", "Steps (one per line)")}>
          <textarea className="field min-h-24" value={d.steps} onChange={(e) => set({ ...d, steps: e.target.value })} />
        </Field>
      </div>
      <Field label={tx("सामग्री", "Resources")}>
        <textarea className="field min-h-16" value={d.resources} onChange={(e) => set({ ...d, resources: e.target.value })} />
      </Field>
      <Field label={tx("मूल्याङ्कन", "Assessment")}>
        <textarea className="field min-h-16" value={d.assessment} onChange={(e) => set({ ...d, assessment: e.target.value })} />
      </Field>
    </div>
  );
  const Field = ({ label, children }: { label: string; children: ReactNode }) => (
    <div>
      <div className={LABEL}>{label}</div>
      {children}
    </div>
  );

  const Stat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) => (
    <div className={CARD}>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      {sub && <div className="mt-1 text-sm text-slate-500">{sub}</div>}
    </div>
  );

  /* सम्पूर्ण योजना छाप्ने: सबै एकाइ र पाठ, लाइनबाइलाइन तालिकामा, हस्ताक्षर सहित */
  const printWholePlan = async () => {
    if (!csId || !orgId) return;
    const [cs, campusRes] = await Promise.all([
      supabase.from("class_subjects").select("class_id,teacher_user_id").eq("id", csId).maybeSingle(),
      supabase.from("organizations").select("head_name").eq("id", orgId).maybeSingle(),
    ]);
    const csRow = cs.data as { class_id: string; teacher_user_id: string | null } | null;
    let deptHeadName = "";
    if (csRow) {
      const cls = await supabase.from("classes").select("department_id").eq("id", csRow.class_id).maybeSingle();
      const deptId = (cls.data as { department_id: string } | null)?.department_id;
      if (deptId) {
        const hm = await supabase.from("memberships").select("user_id").eq("org_id", orgId).eq("department_id", deptId).eq("role", "department_head").eq("is_active", true).limit(1).maybeSingle();
        const uid = (hm.data as { user_id: string } | null)?.user_id;
        if (uid) {
          const pr = await supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle();
          deptHeadName = (pr.data as { full_name: string } | null)?.full_name ?? "";
        }
      }
    }
    const teacherName = useAuthStore.getState().profile?.fullName ?? "";
    const chief = (campusRes.data as { head_name: string | null } | null)?.head_name ?? "";

    const unitRows = plan.units.map((u) => [
      tx("एकाइ", "Unit"),
      String(u.unitNo),
      u.title,
      u.topics || "—",
      u.plannedLh,
      u.startDate ? displayDate(u.startDate, datePref) : "—",
      u.endDate ? displayDate(u.endDate, datePref) : "—",
      statusText(u.status),
    ] as (string | number)[]);
    const lessonRows = plan.lessons.map((l) => [
      tx("पाठ", "Lesson"),
      "—",
      l.title,
      l.objectives || "—",
      l.lh,
      displayDate(l.planDate, datePref),
      displayDate(l.planDate, datePref),
      statusText(l.status),
    ] as (string | number)[]);

    printOrPdf({
      title: tx("सम्पूर्ण शिक्षण योजना", "Complete teaching plan"),
      campus: campusName,
      meta: [
        [tx("कक्षा-विषय", "Class-subject"), csLabel(csId)],
        [tx("शैक्षिक वर्ष", "Academic year"), cal.yearName ?? "—"],
        [tx("कुल एकाइ", "Total units"), String(plan.units.length)],
        [tx("कुल पाठ योजना", "Total lesson plans"), String(plan.lessons.length)],
        [tx("योजना LH / कक्षा कुल LH", "Planned LH / class total LH"), `${plan.units.reduce((x, u) => x + u.plannedLh, 0)} / ${selected?.totalLh ?? 0}`],
      ],
      headers: [tx("प्रकार", "Type"), tx("नं", "No."), tx("शीर्षक", "Title"), tx("विषयवस्तु / उद्देश्य", "Topics / Objectives"), "LH", tx("सुरु", "From"), tx("अन्त्य", "To"), tx("स्थिति", "Status")],
      rows: [...unitRows, ...lessonRows],
      signatures: [
        { role: tx("तयार गर्ने (शिक्षक)", "Prepared by (Teacher)"), name: teacherName },
        { role: tx("सदर गर्ने (विभागीय प्रमुख)", "Approved by (Department head)"), name: deptHeadName },
        { role: tx("प्रमाणित गर्ने (क्याम्पस प्रमुख)", "Certified by (Campus Chief)"), name: chief },
      ],
    });
  };

  const tabBtn = (t: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(t)}
      className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === t ? "bg-brand text-white shadow-sm" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* शीर्षक र tab */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">{tx("शिक्षण योजना", "Teaching plans")}</h1>
        <div className="flex flex-wrap gap-2">
          {tabBtn("units", tx("एकाइ योजना", "Unit plans"))}
          {tabBtn("lessons", tx("दैनिक पाठ योजना", "Daily lesson plans"))}
          {canApprove && tabBtn("approve", tx(`स्वीकृति (${pending.length})`, `Approvals (${pending.length})`))}
        </div>
      </div>

      {mine.error && <p className="text-sm text-red-600">{mine.error}</p>}

      {tab !== "approve" && csId && (
        <div className="flex justify-end">
          <button type="button" className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => void printWholePlan()}>
            {tx("सम्पूर्ण योजना प्रिन्ट / PDF", "Print / PDF whole plan")}
          </button>
        </div>
      )}

      {/* कक्षा-विषय छनोट */}
      {tab !== "approve" && (
        <div className={CARD}>
          <Field label={tx("कक्षा-विषय", "Class-subject")}>
            <select className="field" value={csId} onChange={(e) => setCsId(e.target.value)}>
              <option value="">{tx("छान्नुहोस्", "Select")}</option>
              {mine.items.map((c) => <option key={c.id} value={c.id}>{csLabel(c.id)}</option>)}
            </select>
          </Field>
        </div>
      )}

      {/* कार्यतालिका सारांश */}
      {tab !== "approve" && csId && selected && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={SECTION_TITLE}>
              {csLabel(csId)}
              {cal.yearName && <span className="ml-2 text-sm font-normal text-slate-500">({tx("शैक्षिक वर्ष", "Academic year")} {cal.yearName})</span>}
            </h2>
          </div>
          {cal.yearName ? (
            <div className="grid gap-4 md:grid-cols-2">
              <Stat label={tx("खुद पढाउने दिन", "Net teaching days")} value={`${cal.netTeachingDays} ${tx("दिन", "days")}`} sub={`${tx("योजना LH", "Planned LH")}: ${plan.units.reduce((s, u) => s + u.plannedLh, 0)} / ${selected.totalLh}`} />
              <Stat label={tx("कुल कार्यदिन", "Total working days")} value={`${cal.totalWorkingDays} ${tx("दिन", "days")}`} sub={tx("साप्ताहिक बिदा बाहेक", "Excluding weekly off")} />
              <div className={CARD}>
                <div className="text-sm text-slate-500">{tx("त्रैमासिक परीक्षा", "Term exams")}</div>
                <div className="mt-2 space-y-1 text-sm text-slate-800">
                  {cal.exams.length === 0 && <div>{tx("कुनै छैन", "None")}</div>}
                  {cal.exams.map((e) => <div key={e.id}>{e.title}: {displayDate(e.startDate, datePref)} – {displayDate(e.endDate ?? e.startDate, datePref)}</div>)}
                </div>
              </div>
              <div className={CARD}>
                <div className="text-sm text-slate-500">{tx("बिदा", "Vacations")}</div>
                <div className="mt-2 space-y-1 text-sm text-slate-800">
                  {cal.vacations.length === 0 && <div>{tx("कुनै छैन", "None")}</div>}
                  {cal.vacations.map((e) => <div key={e.id}>{e.title}: {displayDate(e.startDate, datePref)} – {displayDate(e.endDate ?? e.startDate, datePref)}</div>)}
                </div>
              </div>
            </div>
          ) : (
            <div className={`${CARD} text-sm text-amber-700`}>{tx("सक्रिय शैक्षिक वर्ष छैन।", "No active academic year.")}</div>
          )}
        </section>
      )}

      {/* एकाइ योजना */}
      {tab === "units" && csId && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className={SECTION_TITLE}>{tx("एकाइ योजना", "Unit plans")} <span className="text-sm font-normal text-slate-500">({plan.units.length})</span></h2>
            <button
              type="button"
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90"
              onClick={() => setUnitModal({ id: null, draft: emptyUnit(plan.units.length + 1), startInEdit: true })}
            >
              {tx("+ नयाँ एकाइ", "+ Add unit")}
            </button>
          </div>

          <div className="space-y-4">
            {plan.units.map((u) => (
              <div
                key={u.id}
                onDoubleClick={() => openUnit(u, false)}
                className={`${CARD} cursor-pointer transition hover:border-brand/40`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="font-semibold text-slate-900">{tx("एकाइ", "Unit")} {u.unitNo}: {u.title}</div>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                      <span className={`${CHIP} ${statusCls(u.status)}`}>{statusText(u.status)}</span>
                      <span>{tx("योजना LH", "Planned LH")}: {u.plannedLh}</span>
                      {u.startDate && <span>{displayDate(u.startDate, datePref)}{u.endDate ? ` – ${displayDate(u.endDate, datePref)}` : ""}</span>}
                    </div>
                  </div>
                  <ItemMenu actions={unitActions(u)} />
                </div>
              </div>
            ))}
            {!plan.loading && plan.units.length === 0 && (
              <div className={`${CARD} text-center text-sm text-slate-500`}>{tx("अहिलेसम्म कुनै एकाइ छैन। माथिको \"+ नयाँ एकाइ\" बाट थप्नुहोस्।", "No units yet. Use \"+ Add unit\" above.")}</div>
            )}
          </div>
        </section>
      )}

      {/* दैनिक पाठ योजना */}
      {tab === "lessons" && csId && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className={SECTION_TITLE}>{tx("दैनिक पाठ योजना", "Daily lesson plans")} <span className="text-sm font-normal text-slate-500">({plan.lessons.length})</span></h2>
            <button
              type="button"
              className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:opacity-90"
              onClick={() => setLessonModal({ id: null, draft: { ...emptyLesson(), planDate: new Date().toISOString().slice(0, 10) }, startInEdit: true })}
            >
              {tx("+ नयाँ पाठ योजना", "+ New lesson plan")}
            </button>
          </div>

          <div className="space-y-4">
            {plan.lessons.map((l) => (
              <div key={l.id} onDoubleClick={() => openLesson(l, false)} className={`${CARD} cursor-pointer transition hover:border-brand/40`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-2">
                    <div className="font-semibold text-slate-900">{l.title}</div>
                    <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
                      <span className={`${CHIP} ${statusCls(l.status)}`}>{statusText(l.status)}</span>
                      <span>{displayDate(l.planDate, datePref)}</span>
                      <span>LH {l.lh}</span>
                    </div>
                  </div>
                  <ItemMenu actions={lessonActions(l)} />
                </div>
              </div>
            ))}
            {!plan.loading && plan.lessons.length === 0 && (
              <div className={`${CARD} text-center text-sm text-slate-500`}>{tx("अहिलेसम्म कुनै पाठ योजना छैन।", "No lesson plans yet.")}</div>
            )}
          </div>
        </section>
      )}

      {/* स्वीकृति */}
      {tab === "approve" && (
        <section className="space-y-4">
          <h2 className={SECTION_TITLE}>{tx("स्वीकृति बाँकी", "Waiting for approval")}</h2>
          {pending.length === 0 && <div className={`${CARD} text-center text-sm text-slate-500`}>{tx("स्वीकृति बाँकी छैन।", "Nothing waiting for approval.")}</div>}
          {pending.map((u) => (
            <div key={u.id} className={`${CARD} flex flex-wrap items-center justify-between gap-4`}>
              <div className="text-sm font-medium text-slate-900">{tx("एकाइ", "Unit")} {u.unit_no}: {u.title}</div>
              <button
                type="button"
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
                onClick={() => void run(() => plan.setStatus("course_units", u.id, "approved"), tx("स्वीकृत भयो", "Approved"))}
              >
                {tx("स्वीकृत गर्नुहोस्", "Approve")}
              </button>
            </div>
          ))}
        </section>
      )}

      {/* नयाँ पाठ योजना modal */}
      {lessonModal && (
        <RecordModal
          open
          startInEdit={lessonModal.startInEdit}
          title={lessonModal.id ? tx("पाठ योजना सम्पादन", "Edit lesson plan") : tx("नयाँ पाठ योजना", "New lesson plan")}
          onClose={() => setLessonModal(null)}
          viewContent={<div />}
          editContent={
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tx("एकाइ (वैकल्पिक)", "Unit (optional)")}>
                <select className="field" value={lessonModal.draft.unitId} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, unitId: e.target.value } })}>
                  <option value="">{tx("छान्नुहोस्", "Select")}</option>
                  {plan.units.map((u) => <option key={u.id} value={u.id}>{`${u.unitNo}: ${u.title}`}</option>)}
                </select>
              </Field>
              <BsDateInput label={tx("मिति", "Date")} value={lessonModal.draft.planDate} onChange={(iso) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, planDate: iso } })} />
              <div className="sm:col-span-2">
                <Field label={tx("पाठको शीर्षक *", "Lesson title *")}>
                  <input className="field" value={lessonModal.draft.title} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, title: e.target.value } })} />
                </Field>
              </div>
              <Field label={tx("LH", "LH")}>
                <input className="field" type="number" min={0.5} max={12} step={0.5} value={lessonModal.draft.lh} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, lh: Number(e.target.value) } })} />
              </Field>
              <Field label={tx("उद्देश्य", "Objectives")}>
                <textarea className="field min-h-16" value={lessonModal.draft.objectives} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, objectives: e.target.value } })} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={tx("चरणहरू (प्रत्येक लाइनमा एउटा)", "Steps (one per line)")}>
                  <textarea className="field min-h-24" value={lessonModal.draft.steps} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, steps: e.target.value } })} />
                </Field>
              </div>
              <Field label={tx("सामग्री", "Resources")}>
                <textarea className="field min-h-16" value={lessonModal.draft.resources} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, resources: e.target.value } })} />
              </Field>
              <Field label={tx("मूल्याङ्कन", "Assessment")}>
                <textarea className="field min-h-16" value={lessonModal.draft.assessment} onChange={(e) => setLessonModal({ ...lessonModal, draft: { ...lessonModal.draft, assessment: e.target.value } })} />
              </Field>
            </div>
          }
          onSave={async () => {
            const err = await plan.saveLesson(lessonModal.draft, lessonModal.id);
            if (err) toast.error(errText(err));
            else {
              toast.success(tx("सेभ भयो", "Saved"));
              setLessonModal(null);
            }
            return !err;
          }}
          onCancel={() => setLessonModal(null)}
        />
      )}

      {/* एकाइ: view / edit / नयाँ */}
      {unitModal && (() => {
        const rec = unitModal.id ? plan.units.find((u) => u.id === unitModal.id) ?? null : null;
        const status: PlanStatus = rec?.status ?? "draft";
        const d = unitModal.draft;
        return (
          <RecordModal
            open
            startInEdit={unitModal.startInEdit}
            title={rec ? `${tx("एकाइ", "Unit")} ${d.unitNo}: ${d.title}` : tx("नयाँ एकाइ", "New unit")}
            onClose={() => setUnitModal(null)}
            viewContent={
              rec ? (
                <dl className="grid gap-4 sm:grid-cols-2">
                  <Field label={tx("सुरु मिति", "From")}><div>{d.startDate ? displayDate(d.startDate, datePref) : "—"}</div></Field>
                  <Field label={tx("अन्त्य मिति", "To")}><div>{d.endDate ? displayDate(d.endDate, datePref) : "—"}</div></Field>
                  <Field label={tx("योजना LH", "Planned LH")}><div>{d.plannedLh}</div></Field>
                  <Field label={tx("स्थिति", "Status")}><div>{statusText(status)}</div></Field>
                  <div className="sm:col-span-2"><Field label={tx("मुख्य विषयवस्तु", "Main topics")}><div className="whitespace-pre-wrap">{d.topics || "—"}</div></Field></div>
                  <div className="sm:col-span-2"><Field label={tx("शिक्षण विधि", "Teaching methods")}><div className="whitespace-pre-wrap">{d.methods || "—"}</div></Field></div>
                  <div className="sm:col-span-2"><Field label={tx("सामग्री", "Materials")}><div className="whitespace-pre-wrap">{d.materials || "—"}</div></Field></div>
                  <div className="sm:col-span-2"><Field label={tx("मूल्याङ्कन", "Assessment")}><div className="whitespace-pre-wrap">{d.assessment || "—"}</div></Field></div>
                </dl>
              ) : <div />
            }
            editContent={unitForm(d, (nd) => setUnitModal({ ...unitModal, draft: nd }))}
            canEdit={!rec || status === "draft"}
            canDelete={!!rec && status === "draft"}
            onDelete={() => { if (rec) { setUnitModal(null); void run(() => plan.remove("course_units", rec.id), tx("मेटियो", "Deleted")); } }}
            onSave={saveUnitModal}
            onCancel={() => setUnitModal(null)}
            exportTable={rec ? unitExport({ ...d }, status) : undefined}
            exportName={`unit-${d.unitNo}`}
          />
        );
      })()}

      {/* पाठ योजना: view / edit / नयाँ */}
      {lessonModal && (() => {
        const rec = lessonModal.id ? plan.lessons.find((l) => l.id === lessonModal.id) ?? null : null;
        const status: PlanStatus = rec?.status ?? "draft";
        const d = lessonModal.draft;
        const stepsList = d.steps.split("\n").map((x) => x.trim()).filter(Boolean);
        return (
          <RecordModal
            open
            startInEdit={lessonModal.startInEdit}
            title={rec ? d.title : tx("नयाँ पाठ योजना", "New lesson plan")}
            onClose={() => setLessonModal(null)}
            viewContent={
              rec ? (
                <dl className="grid gap-4 sm:grid-cols-2">
                  <Field label={tx("मिति", "Date")}><div>{displayDate(d.planDate, datePref)}</div></Field>
                  <Field label="LH"><div>{d.lh}</div></Field>
                  <div className="sm:col-span-2"><Field label={tx("उद्देश्य", "Objectives")}><div className="whitespace-pre-wrap">{d.objectives || "—"}</div></Field></div>
                  <div className="sm:col-span-2">
                    <Field label={tx("चरणहरू", "Steps")}>
                      <ol className="list-decimal space-y-1 pl-5">{stepsList.map((x, i) => <li key={i}>{x}</li>)}</ol>
                    </Field>
                  </div>
                  <div className="sm:col-span-2"><Field label={tx("सामग्री", "Resources")}><div className="whitespace-pre-wrap">{d.resources || "—"}</div></Field></div>
                  <div className="sm:col-span-2"><Field label={tx("मूल्याङ्कन", "Assessment")}><div className="whitespace-pre-wrap">{d.assessment || "—"}</div></Field></div>
                </dl>
              ) : <div />
            }
            editContent={lessonForm(d, (nd) => setLessonModal({ ...lessonModal, draft: nd }), plan.units)}
            canEdit={!rec || status === "draft"}
            canDelete={!!rec && status === "draft"}
            onDelete={() => { if (rec) { setLessonModal(null); void run(() => plan.remove("lesson_plans", rec.id), tx("मेटियो", "Deleted")); } }}
            onSave={saveLessonModal}
            onCancel={() => setLessonModal(null)}
            exportTable={rec ? lessonExport(d, status, stepsList) : undefined}
            exportName={`lesson-${d.planDate}`}
          />
        );
      })()}

      {busy && <div className="fixed bottom-4 right-4 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg">{tx("कार्य हुँदैछ…", "Working…")}</div>}
    </div>
  );
}

