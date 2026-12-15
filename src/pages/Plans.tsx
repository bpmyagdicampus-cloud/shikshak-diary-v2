import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { printOrPdf } from "../lib/exporters";
import { unitExport, lessonExport, unitToDraft, lessonToDraft } from "../lib/planExport";
import { useCalendarSummary } from "../hooks/useCalendarSummary";
import { useMyClassSubjectsForPlan, usePlanning, type LessonDraft, type LessonRow, type PlanStatus, type UnitDraft, type UnitRow } from "../hooks/usePlanning";
import RecordModal from "../components/common/RecordModal";
import PlanFilters, { type PlanTab } from "../components/plans/PlanFilters";
import PlanSummaryCards from "../components/plans/PlanSummaryCards";
import PlanTableDesktop from "../components/plans/PlanTableDesktop";
import PlanCardMobile from "../components/plans/PlanCardMobile";
import { UnitFormFields, LessonFormFields } from "../components/plans/PlanFormFields";
import { UnitView, LessonView } from "../components/plans/PlanViewContent";
import type { PlanAction, PlanRow } from "../components/plans/planTypes";
import { unitSchema, lessonSchema, fieldErrors } from "../lib/validators";
import { logAudit, type AuditEvent } from "../lib/audit";
import { cleanSteps } from "../lib/planSteps";
import { useSearchParams } from "react-router-dom";
import { useDraft } from "../hooks/useDraft";
import DraftBanner from "../components/common/DraftBanner";
import { todayIso } from "../lib/calendarDays";
import BlendedTab from "../components/plans/BlendedTab";
import AcademicCalendarTable from "../components/plans/AcademicCalendarTable";
import AnnualPlanDocument from "../components/plans/AnnualPlanDocument";
import { usePlanSignatories } from "../hooks/usePlanSignatories";
import { useAcademicCalendar } from "../hooks/useAcademicCalendar";
import { downloadExcel, downloadWord, type ExportTable } from "../lib/exporters";

/** शिक्षण योजना: container. Logic र Supabase hook उस्तै; प्रस्तुति घटकहरूमा। */

const emptyUnit = (next: number): UnitDraft => ({ unitNo: next, title: "", topics: "", plannedLh: 0, startDate: todayIso(), endDate: todayIso(), methods: "", materials: "", assessment: "" });
const emptyLesson = (): LessonDraft => ({ unitId: "", planDate: new Date().toISOString().slice(0, 10), lh: 1, title: "", objectives: "", steps: "", resources: "", assessment: "" });

interface PendingUnit { id: string; title: string; unit_no: number }

export default function Plans() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const [org, setOrg] = useState<{ address: string | null } | null>(null);
  useEffect(() => {
    if (!orgId) return;
    supabase.from("organizations").select("address").eq("id", orgId).maybeSingle().then(({ data }) => setOrg((data as { address: string | null } | null) ?? null));
  }, [orgId]);
  const mine = useMyClassSubjectsForPlan();
  const cal = useCalendarSummary();

  const [params] = useSearchParams();
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<PlanTab>(initialTab === "lessons" || initialTab === "blended" || initialTab === "approve" ? initialTab : "units");
  const [csId, setCsId] = useState("");
  const [search, setSearch] = useState("");
  const plan = usePlanning(csId || null);
  const selected = mine.items.find((x) => x.id === csId) ?? null;
  const canApprove = can.campusAdmin || can.deptHead;
  const [pending, setPending] = useState<PendingUnit[]>([]);
  const [unitModal, setUnitModal] = useState<{ id: string | null; draft: UnitDraft; startInEdit: boolean } | null>(null);
  const [lessonModal, setLessonModal] = useState<{ id: string | null; draft: LessonDraft; startInEdit: boolean } | null>(null);
  const unitStore = useDraft<UnitDraft>("plan:unit:new", emptyUnit(1));
  const lessonStore = useDraft<LessonDraft>("plan:lesson:new", emptyLesson());
  const unitBase = useRef("");
  const lessonBase = useRef("");
  const [unitBanner, setUnitBanner] = useState<number | null>(null);
  const [lessonBanner, setLessonBanner] = useState<number | null>(null);
  useEffect(() => {
    if (!unitModal) { unitBase.current = ""; return; }
    if (unitModal.id) return;
    if (unitBase.current === "") { unitBase.current = JSON.stringify(unitModal.draft); setUnitBanner(unitStore.peek()?.t ?? null); return; }
    if (JSON.stringify(unitModal.draft) !== unitBase.current) unitStore.setValue(unitModal.draft);
  }, [unitModal]);
  useEffect(() => {
    if (!lessonModal) { lessonBase.current = ""; return; }
    if (lessonModal.id) return;
    if (lessonBase.current === "") { lessonBase.current = JSON.stringify(lessonModal.draft); setLessonBanner(lessonStore.peek()?.t ?? null); return; }
    if (JSON.stringify(lessonModal.draft) !== lessonBase.current) lessonStore.setValue(lessonModal.draft);
  }, [lessonModal]);
  const [busy, setBusy] = useState(false);
  const [annualOpen, setAnnualOpen] = useState(false);
  const sign = usePlanSignatories(csId || null);
  const calendar = useAcademicCalendar(csId || null);

  useEffect(() => {
    if (!orgId || !canApprove) return setPending([]);
    supabase.from("course_units").select("id,title,unit_no").eq("org_id", orgId).eq("status", "submitted").then(({ data, error }) => {
      if (error) toast.error(error.message);
      else setPending(asRows<PendingUnit>(data));
    });
  }, [orgId, canApprove, plan.units]);

  const statusLabel = (s: PlanStatus) => ({ draft: tx("मस्यौदा", "Draft"), submitted: tx("पेश गरिएको", "Submitted"), approved: tx("स्वीकृत", "Approved") })[s];
  const csLabel = (id: string) => {
    const c = mine.items.find((x) => x.id === id);
    return c ? `${pick(c.classNameNe, c.classNameEn)} · ${pick(c.subjectNameNe, c.subjectNameEn)}` : "—";
  };
  const exportCtx = { tx, statusLabel, campusName, csLabel: csLabel(csId), yearName: cal.yearName, datePref };

  const run = async (op: () => Promise<string | null>, ok: string, audit?: AuditEvent): Promise<boolean> => {
    setBusy(true);
    const err = await op();
    setBusy(false);
    if (err) { toast.error(err); return false; }
    toast.success(ok);
    if (audit) void logAudit(audit);
    return true;
  };
  const [unitErr, setUnitErr] = useState<Record<string, string>>({});
  const [lessonErr, setLessonErr] = useState<Record<string, string>>({});

  const errText = (key: string): string =>
    ({
      select_class: tx("कक्षा-विषय छनोट गर्नुहोस्।", "Select a class-subject."),
      title_required: tx("शीर्षक आवश्यक छ।", "Title is required."),
      bad_lh: tx("LH सही हुनुपर्छ।", "LH is not valid."),
      bad_dates: tx("अन्त्य मिति सुरु मितिभन्दा पछि हुनुपर्छ।", "End date must be after start date."),
      bad_date: tx("मिति आवश्यक छ।", "Date is required."),
    } as Record<string, string>)[key] ?? key;

  /* ---- पङ्क्ति र action ---- */
  const unitRows: PlanRow[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plan.units
      .filter((u) => !q || u.title.toLowerCase().includes(q))
      .map((u) => ({
        id: u.id, kind: "unit" as const, title: `${tx("एकाइ", "Unit")} ${u.unitNo}: ${u.title}`,
        dateLabel: u.startDate ? `${displayDate(u.startDate, datePref)}${u.endDate ? ` – ${displayDate(u.endDate, datePref)}` : ""}` : "—",
        lh: u.plannedLh, status: u.status, actions: unitActions(u),
      }));
  }, [plan.units, search, datePref, canApprove]); // eslint-disable-line react-hooks/exhaustive-deps

  const lessonRows: PlanRow[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plan.lessons
      .filter((l) => !q || l.title.toLowerCase().includes(q))
      .map((l) => ({
        id: l.id, kind: "lesson" as const, title: l.title, dateLabel: displayDate(l.planDate, datePref),
        lh: l.lh, status: l.status, actions: lessonActions(l),
      }));
  }, [plan.lessons, search, datePref, canApprove]); // eslint-disable-line react-hooks/exhaustive-deps

  function unitActions(u: UnitRow): PlanAction[] {
    const acts: PlanAction[] = [{ key: "view", label: tx("हेर्नुहोस्", "View"), onClick: () => openUnit(u, false) }];
    if (u.status === "draft") {
      acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => openUnit(u, true) });
      acts.push({ key: "submit", label: tx("पेश गर्नुहोस्", "Submit"), onClick: () => void run(() => plan.setStatus("course_units", u.id, "submitted"), tx("पेश गरियो", "Submitted"), { action: "submit", entityType: "course_unit", entityId: u.id, summary: "Unit submitted" }) });
      acts.push({ key: "delete", label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void run(() => plan.remove("course_units", u.id), tx("मेटियो", "Deleted"), { action: "delete", entityType: "course_unit", entityId: u.id, summary: "Unit deleted" }) });
    }
    if (u.status === "submitted" && canApprove) {
      acts.push({ key: "approve", label: tx("स्वीकृत गर्नुहोस्", "Approve"), onClick: () => void run(() => plan.setStatus("course_units", u.id, "approved"), tx("स्वीकृत भयो", "Approved"), { action: "approve", entityType: "course_unit", entityId: u.id, summary: "Unit approved" }) });
    }
    return acts;
  }

  function lessonActions(l: LessonRow): PlanAction[] {
    const acts: PlanAction[] = [{ key: "view", label: tx("हेर्नुहोस्", "View"), onClick: () => openLesson(l, false) }];
    if (l.status === "draft") {
      acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => openLesson(l, true) });
      acts.push({ key: "submit", label: tx("पेश गर्नुहोस्", "Submit"), onClick: () => void run(() => plan.setStatus("lesson_plans", l.id, "submitted"), tx("पेश गरियो", "Submitted"), { action: "submit", entityType: "lesson_plan", entityId: l.id, summary: "Lesson plan submitted" }) });
      acts.push({ key: "delete", label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void run(() => plan.remove("lesson_plans", l.id), tx("मेटियो", "Deleted"), { action: "delete", entityType: "lesson_plan", entityId: l.id, summary: "Lesson plan deleted" }) });
    }
    if (l.status === "submitted" && canApprove) {
      acts.push({ key: "approve", label: tx("स्वीकृत गर्नुहोस्", "Approve"), onClick: () => void run(() => plan.setStatus("lesson_plans", l.id, "approved"), tx("स्वीकृत भयो", "Approved"), { action: "approve", entityType: "lesson_plan", entityId: l.id, summary: "Lesson plan approved" }) });
    }
    return acts;
  }

  /* ---- modal खोल्ने/सेभ गर्ने ---- */
  const openUnit = (u: UnitRow, edit: boolean) => setUnitModal({ id: u.id, startInEdit: edit, draft: unitToDraft(u) });
  const openLesson = (l: LessonRow, edit: boolean) => setLessonModal({ id: l.id, startInEdit: edit, draft: lessonToDraft(l) });

  const saveUnit = async (): Promise<boolean> => {
    if (!unitModal) return false;
    const parsed = unitSchema.safeParse(unitModal.draft);
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setUnitErr(found);
    if (Object.keys(found).length > 0) return false;
    const err = await plan.saveUnit(unitModal.draft, unitModal.id);
    if (err) { toast.error(errText(err)); return false; }
    toast.success(tx("सेभ भयो", "Saved"));
    void logAudit({ action: unitModal.id ? "update" : "create", entityType: "course_unit", entityId: unitModal.id, summary: `Unit ${unitModal.draft.unitNo} ${unitModal.id ? "updated" : "created"}` });
    if (!unitModal.id) unitStore.clear();
    setUnitModal(null);
    return true;
  };

  const saveLesson = async (): Promise<boolean> => {
    if (!lessonModal) return false;
    const parsed = lessonSchema.safeParse(lessonModal.draft);
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setLessonErr(found);
    if (Object.keys(found).length > 0) return false;
    const err = await plan.saveLesson({ ...lessonModal.draft, steps: cleanSteps(lessonModal.draft.steps) }, lessonModal.id);
    if (err) { toast.error(errText(err)); return false; }
    toast.success(tx("सेभ भयो", "Saved"));
    void logAudit({ action: lessonModal.id ? "update" : "create", entityType: "lesson_plan", entityId: lessonModal.id, summary: `Lesson plan ${lessonModal.id ? "updated" : "created"}` });
    if (!lessonModal.id) lessonStore.clear();
    setLessonModal(null);
    return true;
  };

  /* ---- सम्पूर्ण योजना प्रिन्ट (पहिलेकै logic) ---- */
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
    const unitRowsPrint = plan.units.map((u) => [tx("एकाइ", "Unit"), String(u.unitNo), u.title, u.topics || "—", u.plannedLh, u.startDate ? displayDate(u.startDate, datePref) : "—", u.endDate ? displayDate(u.endDate, datePref) : "—", statusLabel(u.status)] as (string | number)[]);
    const lessonRowsPrint = plan.lessons.map((l) => [tx("पाठ", "Lesson"), "—", l.title, l.objectives || "—", l.lh, displayDate(l.planDate, datePref), displayDate(l.planDate, datePref), statusLabel(l.status)] as (string | number)[]);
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
      rows: [...unitRowsPrint, ...lessonRowsPrint],
      signatures: [
        { role: tx("तयार गर्ने (शिक्षक)", "Prepared by (Teacher)"), name: teacherName },
        { role: tx("सदर गर्ने (विभागीय प्रमुख)", "Approved by (Department head)"), name: deptHeadName },
        { role: tx("प्रमाणित गर्ने (क्याम्पस प्रमुख)", "Certified by (Campus Chief)"), name: chief },
      ],
    });
  };

  const csOptions = mine.items.map((c) => ({ id: c.id, label: csLabel(c.id) }));
  const annualExport = (withCal: boolean): ExportTable => ({
    title: tx("वार्षिक शिक्षण योजना", "Annual teaching plan"),
    campus: campusName,
    meta: [[tx("शिक्षक", "Teacher"), sign.teacher], [tx("कुल LH", "Total LH"), String(selected?.totalLh ?? 0)]],
    headers: ["S.N.", tx("एकाइ", "Unit"), tx("मुख्य विषयवस्तु", "Main topics"), "LH", tx("अवधि", "Duration"), tx("विधि र सामग्री", "Methods & materials"), tx("मूल्याङ्कन", "Assessment")],
    rows: plan.units.map((u, i) => [i + 1, u.title, u.topics || "—", u.plannedLh, [u.startDate ? displayDate(u.startDate, datePref) : "", u.endDate ? displayDate(u.endDate, datePref) : ""].filter(Boolean).join(" – ") || "—", [u.methods, u.materials].filter(Boolean).join(" / ") || "—", u.assessment || "—"]),
    footer: withCal ? calendar.items.map((c) => `${c.title}: ${displayDate(c.start_date, datePref)} – ${displayDate(c.end_date, datePref)}`).join("  |  ") : undefined,
    signatures: [
      { role: tx("विषय शिक्षक", "Subject Teacher"), name: sign.teacher },
      { role: tx("विभागीय प्रमुख", "Head of Department"), name: sign.hod },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: sign.chief },
    ],
  });

  const listExport = (): ExportTable =>
    tab === "lessons"
      ? {
          title: tx("दैनिक पाठ योजना", "Daily lesson plans"), campus: campusName,
          meta: [[tx("कक्षा-विषय", "Class-subject"), csLabel(csId)]],
          headers: [tx("मिति", "Date"), tx("पाठ", "Lesson"), "LH", tx("स्थिति", "Status")],
          rows: plan.lessons.map((l) => [displayDate(l.planDate, datePref), l.title, l.lh, statusLabel(l.status)]),
        }
      : {
          title: tx("एकाइ योजना", "Unit plans"), campus: campusName,
          meta: [[tx("कक्षा-विषय", "Class-subject"), csLabel(csId)]],
          headers: [tx("नं", "No."), tx("एकाइ", "Unit"), tx("विषयवस्तु", "Topics"), "LH", tx("सुरु", "From"), tx("अन्त्य", "To"), tx("स्थिति", "Status")],
          rows: plan.units.map((u) => [u.unitNo, u.title, u.topics || "—", u.plannedLh, u.startDate ? displayDate(u.startDate, datePref) : "—", u.endDate ? displayDate(u.endDate, datePref) : "—", statusLabel(u.status)]),
        };
  const listRows = tab === "lessons" ? lessonRows : unitRows;
  const unitModalRec = unitModal?.id ? plan.units.find((u) => u.id === unitModal.id) ?? null : null;
  const lessonModalRec = lessonModal?.id ? plan.lessons.find((l) => l.id === lessonModal.id) ?? null : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{tx("शिक्षण योजना", "Teaching plans")}</h1>
          <p className="helper mt-1">{tx("एकाइ र दैनिक पाठ योजना व्यवस्थित गर्नुहोस्।", "Organize unit and daily lesson plans.")}</p>
        </div>
        {csId && (tab === "units" || tab === "lessons") && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void printWholePlan()} className="btn-ghost">{tx("सम्पूर्ण योजना प्रिन्ट / PDF", "Print / PDF whole plan")}</button>
            {tab === "units" && <button type="button" onClick={() => setAnnualOpen(true)} disabled={plan.units.length === 0} className="btn-ghost">{tx("वार्षिक योजना हेर्नुहोस्", "View annual plan")}</button>}
            <button type="button" disabled={listRows.length === 0} onClick={() => downloadExcel(listExport(), tab === "lessons" ? "lesson-plans" : "unit-plans")} className="btn-ghost">Excel</button>
            <button type="button" disabled={listRows.length === 0} onClick={() => downloadWord(listExport(), tab === "lessons" ? "lesson-plans" : "unit-plans")} className="btn-ghost">Word</button>
            <button type="button" onClick={() => tab === "lessons" ? setLessonModal({ id: null, draft: emptyLesson(), startInEdit: true }) : setUnitModal({ id: null, draft: emptyUnit(plan.units.length + 1), startInEdit: true })} className="btn">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tab === "lessons" ? tx("नयाँ पाठ योजना", "New lesson plan") : tx("नयाँ एकाइ", "New unit")}
            </button>
          </div>
        )}
      </div>

      {mine.error && <p role="alert" className="body-text text-rose-600">{mine.error}</p>}

      <PlanFilters
        tab={tab} onTab={setTab} canApprove={canApprove} pendingCount={pending.length}
        csId={csId} onCs={setCsId} csOptions={csOptions} search={search} onSearch={setSearch}
      />

      {tab !== "approve" && csId && selected && (
        <section className="space-y-3">
          <h2 className="section-title">
            {csLabel(csId)}
            {cal.yearName && <span className="helper ml-2 font-normal">({tx("शैक्षिक वर्ष", "Academic year")} {cal.yearName})</span>}
          </h2>
          <PlanSummaryCards
            yearName={cal.yearName} netDays={cal.netTeachingDays} workingDays={cal.totalWorkingDays}
            plannedLh={plan.units.reduce((s, u) => s + u.plannedLh, 0)} totalLh={selected.totalLh}
            exams={cal.exams.map((e) => ({ title: e.title, startLabel: displayDate(e.startDate, datePref), endLabel: displayDate(e.endDate ?? e.startDate, datePref) }))}
            vacations={cal.vacations.map((e) => ({ title: e.title, startLabel: displayDate(e.startDate, datePref), endLabel: displayDate(e.endDate ?? e.startDate, datePref) }))}
          />
        </section>
      )}

      {(tab === "units" || tab === "lessons") && csId && (
        <section className="space-y-3">
          {listRows.length === 0 && !plan.loading && (
            <div className="card flex flex-col items-center gap-3 py-12 text-center">
              <p className="card-title">{tab === "lessons" ? tx("अहिलेसम्म कुनै पाठ योजना छैन", "No lesson plans yet") : tx("अहिलेसम्म कुनै एकाइ छैन", "No units yet")}</p>
              <p className="helper max-w-xs">{tx("माथिको बटनबाट नयाँ थप्नुहोस्।", "Use the button above to add one.")}</p>
            </div>
          )}
          {listRows.length > 0 && (
            <>
              <PlanTableDesktop rows={listRows} onOpen={(r) => r.kind === "unit" ? openUnit(plan.units.find((u) => u.id === r.id)!, false) : openLesson(plan.lessons.find((l) => l.id === r.id)!, false)} />
              <PlanCardMobile rows={listRows} onOpen={(r) => r.kind === "unit" ? openUnit(plan.units.find((u) => u.id === r.id)!, false) : openLesson(plan.lessons.find((l) => l.id === r.id)!, false)} />
            </>
          )}
        </section>
      )}

      {tab === "blended" && csId && (
        <BlendedTab csId={csId} csLabel={csLabel(csId)} campusName={campusName} units={plan.units} canApprove={canApprove} search={search} />
      )}

      {tab === "units" && csId && <AcademicCalendarTable csId={csId} />}

      {annualOpen && csId && (
        <RecordModal
          open
          title={tx("वार्षिक शिक्षण योजना", "Annual teaching plan")}
          onClose={() => setAnnualOpen(false)}
          viewContent={
            <AnnualPlanDocument
              campusName={campusName}
              campusAddress={org?.address ?? ""}
              title={`${csLabel(csId)} (${cal.yearName ?? ""})`}
              teacherName={sign.teacher}
              totalLh={selected?.totalLh ?? 0}
              units={plan.units}
              calendar={calendar.items}
              calendarState={calendar.state}
              hodName={sign.hod}
              chiefName={sign.chief}
              datePref={datePref}
              onExcel={(withCal) => downloadExcel(annualExport(withCal), "annual-plan")}
              onWord={(withCal) => downloadWord(annualExport(withCal), "annual-plan")}
            />
          }
        />
      )}

      {tab === "approve" && (
        <section className="space-y-3">
          <h2 className="section-title">{tx("स्वीकृति बाँकी", "Waiting for approval")}</h2>
          {pending.length === 0 && <div className="card py-10 text-center"><p className="card-title">{tx("स्वीकृति बाँकी छैन", "Nothing waiting for approval")}</p></div>}
          <ul className="space-y-3">
            {pending.map((u) => (
              <li key={u.id} className="card flex flex-wrap items-center justify-between gap-3">
                <p className="card-title">{tx("एकाइ", "Unit")} {u.unit_no}: {u.title}</p>
                <button type="button" onClick={() => void run(() => plan.setStatus("course_units", u.id, "approved"), tx("स्वीकृत भयो", "Approved"), { action: "approve", entityType: "course_unit", entityId: u.id, summary: "Unit approved" })} className="btn">{tx("स्वीकृत गर्नुहोस्", "Approve")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* एकाइ: view / edit / नयाँ */}
      {unitModal && (
        <RecordModal
          open
          startInEdit={unitModal.startInEdit}
          title={unitModalRec ? `${tx("एकाइ", "Unit")} ${unitModal.draft.unitNo}: ${unitModal.draft.title}` : tx("नयाँ एकाइ", "New unit")}
          onClose={() => setUnitModal(null)}
          viewContent={unitModalRec ? <UnitView d={unitModal.draft} status={unitModalRec.status} datePref={datePref} /> : <div />}
          editContent={
            <div className="space-y-4">
              {unitBanner !== null && !unitModal.id && (
                <DraftBanner savedAt={unitBanner} onRestore={() => { setUnitModal({ ...unitModal, draft: unitStore.restore() }); setUnitBanner(null); }} onDiscard={() => { unitStore.discard(); setUnitModal({ ...unitModal, draft: emptyUnit(unitModal.draft.unitNo) }); setUnitBanner(null); }} />
              )}
              <UnitFormFields d={unitModal.draft} set={(nd) => setUnitModal({ ...unitModal, draft: nd })} errors={unitErr} />
            </div>
          }
          canEdit={!unitModalRec || unitModalRec.status === "draft"}
          canDelete={!!unitModalRec && unitModalRec.status === "draft"}
          onDelete={() => { if (unitModalRec) { setUnitModal(null); void run(() => plan.remove("course_units", unitModalRec.id), tx("मेटियो", "Deleted"), { action: "delete", entityType: "course_unit", entityId: unitModalRec.id, summary: "Unit deleted" }); } }}
          onSave={saveUnit}
          onCancel={() => setUnitModal(null)}
          exportTable={unitModalRec ? unitExport(unitModal.draft, unitModalRec.status, exportCtx) : undefined}
          exportName={`unit-${unitModal.draft.unitNo}`}
        />
      )}

      {/* पाठ योजना: view / edit / नयाँ */}
      {lessonModal && (
        <RecordModal
          open
          startInEdit={lessonModal.startInEdit}
          title={lessonModalRec ? lessonModal.draft.title : tx("नयाँ पाठ योजना", "New lesson plan")}
          onClose={() => setLessonModal(null)}
          viewContent={lessonModalRec ? <LessonView d={lessonModal.draft} status={lessonModalRec.status} steps={lessonModal.draft.steps.split("\n").map((x) => x.trim()).filter(Boolean)} datePref={datePref} /> : <div />}
          editContent={
            <div className="space-y-4">
              {lessonBanner !== null && !lessonModal.id && (
                <DraftBanner savedAt={lessonBanner} onRestore={() => { setLessonModal({ ...lessonModal, draft: lessonStore.restore() }); setLessonBanner(null); }} onDiscard={() => { lessonStore.discard(); setLessonModal({ ...lessonModal, draft: emptyLesson() }); setLessonBanner(null); }} />
              )}
              <LessonFormFields d={lessonModal.draft} set={(nd) => setLessonModal({ ...lessonModal, draft: nd })} units={plan.units} errors={lessonErr} />
            </div>
          }
          canEdit={!lessonModalRec || lessonModalRec.status === "draft"}
          canDelete={!!lessonModalRec && lessonModalRec.status === "draft"}
          onDelete={() => { if (lessonModalRec) { setLessonModal(null); void run(() => plan.remove("lesson_plans", lessonModalRec.id), tx("मेटियो", "Deleted"), { action: "delete", entityType: "lesson_plan", entityId: lessonModalRec.id, summary: "Lesson plan deleted" }); } }}
          onSave={saveLesson}
          onCancel={() => setLessonModal(null)}
          exportTable={lessonModalRec ? lessonExport(lessonModal.draft, lessonModalRec.status, lessonModal.draft.steps.split("\n").map((x) => x.trim()).filter(Boolean), exportCtx) : undefined}
          exportName={`lesson-${lessonModal.draft.planDate}`}
        />
      )}

      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg md:bottom-6">{tx("कार्य हुँदैछ…", "Working…")}</div>}
    </div>
  );
}
