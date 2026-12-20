import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Plus,
  Eye,
  Upload,
  Send,
  CalendarDays,
  Save,
  X,
  CheckCircle2,
  RotateCcw,
  Building2,
  GraduationCap,
  Search,
  BookOpen,
  Copy,
  Sparkles,
  MoreVertical,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { unitExport, lessonExport, unitToDraft, lessonToDraft } from "../lib/planExport";
import { useCalendarSummary } from "../hooks/useCalendarSummary";
import { useMyClassSubjectsForPlan, usePlanning, type LessonDraft, type LessonRow, type PlanStatus, type UnitDraft, type UnitRow } from "../hooks/usePlanning";
import RecordModal from "../components/common/RecordModal";
import { type PlanTab } from "../components/plans/PlanFilters";
import PlanCardMobile from "../components/plans/PlanCardMobile";
import PlanStatusBadge from "../components/plans/PlanStatusBadge";
import { UnitFormFields, LessonFormFields } from "../components/plans/PlanFormFields";
import { UnitView, LessonView } from "../components/plans/PlanViewContent";
import type { PlanAction, PlanRow } from "../components/plans/planTypes";
import { unitSchema, lessonSchema, fieldErrors } from "../lib/validators";
import { logAudit, type AuditEvent } from "../lib/audit";
import { cleanSteps } from "../lib/planSteps";
import { usePersistedModal } from "../hooks/usePersistedModal";
import { addDays, todayIso } from "../lib/calendarDays";
import { buildOffDateSet, nextTeachingDay, scheduleUnitsSequentially } from "../lib/planScheduler";
import BlendedTab from "../components/plans/BlendedTab";
import AnnualPlanDocument from "../components/plans/AnnualPlanDocument";
import CompactCalendarPanel from "../components/plans/CompactCalendarPanel";
import PlanExcelImportModal from "../components/plans/PlanExcelImportModal";
import CopyPreviousPlanModal from "../components/plans/CopyPreviousPlanModal";
import { usePlanSignatories } from "../hooks/usePlanSignatories";
import { useAcademicCalendar } from "../hooks/useAcademicCalendar";
import { downloadExcel, downloadWord, type ExportTable } from "../lib/exporters";

const emptyUnit = (next: number, startIso?: string): UnitDraft => ({
  unitNo: next,
  title: "",
  topics: "",
  plannedLh: 0,
  startDate: startIso || todayIso(),
  endDate: startIso || todayIso(),
  methods: "",
  materials: "",
  assessment: "",
});
const isNewById = (m: { id: string | null }) => m.id === null;
const emptyLesson = (): LessonDraft => ({
  unitId: "",
  planDate: new Date().toISOString().slice(0, 10),
  lh: 1,
  title: "",
  objectives: "",
  steps: "",
  resources: "",
  assessment: "",
});

interface PendingPlanItem {
  id: string;
  table: "course_units" | "lesson_plans" | "blended_plans";
  kindLabel: string;
  title: string;
  subLabel: string;
  classSubjectId: string;
}

interface OrgBilingual {
  name: string;
  name_en: string | null;
  address: string | null;
  address_en?: string | null;
  affiliated?: string | null;
  affiliated_en?: string | null;
}

export default function Plans() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const isAdminOrHod = can.campusAdmin || can.deptHead;

  // भाषा चयनअनुसार क्याम्पसको नाम, ठेगाना र संलग्नता
  const [org, setOrg] = useState<OrgBilingual | null>(null);
  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const res = await supabase
        .from("organizations")
        .select("name,name_en,address,address_en,affiliated,affiliated_en")
        .eq("id", orgId)
        .maybeSingle();
      if (res.error && /(address_en|affiliated)/i.test(res.error.message)) {
        const fb = await supabase.from("organizations").select("name,name_en,address").eq("id", orgId).maybeSingle();
        setOrg((fb.data as OrgBilingual | null) ?? null);
      } else {
        setOrg((res.data as OrgBilingual | null) ?? null);
      }
    })();
  }, [orgId]);

  const campusName = org ? pick(org.name, org.name_en) : "";
  const campusAddress = org ? pick(org.address ?? "", org.address_en ?? null) : "";
  const campusAffiliated = org ? pick(org.affiliated ?? "", org.affiliated_en ?? null) : "";

  const mine = useMyClassSubjectsForPlan(isAdminOrHod);
  const cal = useCalendarSummary();

  const [params] = useSearchParams();
  const initialTab = params.get("tab");
  const [tab] = useState<PlanTab>(initialTab === "lessons" || initialTab === "blended" || initialTab === "approve" ? initialTab : "units");

  // Admin को लागि Department -> Program -> Subject फिल्टर; Teacher का लागि सिधै विषय (Faculty/Program स्वतः)
  const [deptFilter, setDeptFilter] = useState("");
  const [progFilter, setProgFilter] = useState("");
  const [csId, setCsId] = useState("");
  const [search, setSearch] = useState("");
  const [showCalSide, setShowCalSide] = useState(false);
  const [excelOpen, setExcelOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActionsMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [actionsMenuOpen]);

  const deptOptions = useMemo(() => {
    const map = new Map<string, string>();
    mine.items.forEach((x) => {
      if (x.departmentId) map.set(x.departmentId, pick(x.departmentNameNe, x.departmentNameEn));
    });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [mine.items, pick]);

  const progOptions = useMemo(() => {
    const map = new Map<string, string>();
    mine.items
      .filter((x) => !deptFilter || x.departmentId === deptFilter)
      .forEach((x) => {
        if (x.programId && x.programNameNe) map.set(x.programId, pick(x.programNameNe, x.programNameEn));
      });
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [mine.items, deptFilter, pick]);

  const filteredSubjects = useMemo(
    () =>
      mine.items.filter(
        (x) => (!deptFilter || x.departmentId === deptFilter) && (!progFilter || x.programId === progFilter)
      ),
    [mine.items, deptFilter, progFilter]
  );

  // शिक्षकसँग एउटामात्र विषय वा सूची लोड भएपछि पहिलो विषय स्वतः छान्न मिल्ने
  useEffect(() => {
    if (csId && !mine.items.some((x) => x.id === csId)) setCsId("");
  }, [mine.items, csId]);

  const plan = usePlanning(csId || null);
  const selected = mine.items.find((x) => x.id === csId) ?? null;
  const canApprove = isAdminOrHod;

  const [pendingItems, setPendingItems] = useState<PendingPlanItem[]>([]);
  const [unitModal, setUnitModal] = useState<{ id: string | null; draft: UnitDraft; startInEdit: boolean } | null>(null);
  const [lessonModal, setLessonModal] = useState<{ id: string | null; draft: LessonDraft; startInEdit: boolean } | null>(null);
  usePersistedModal("plan:unit-form", unitModal, setUnitModal, isNewById);
  usePersistedModal("plan:lesson-form", lessonModal, setLessonModal, isNewById);
  const [busy, setBusy] = useState(false);
  const [annualOpen, setAnnualOpen] = useState(false);
  const sign = usePlanSignatories(csId || null);
  const calendar = useAcademicCalendar(csId || null);

  // विभागको Academic Calendar + क्याम्पसको बिदा/परीक्षाबाट पढाइ नहुने दिनको सेट
  const offDates = useMemo(
    () =>
      buildOffDateSet(calendar.items, [
        ...cal.vacations.map((v) => ({ startDate: v.startDate, endDate: v.endDate })),
        ...cal.exams.map((e) => ({ startDate: e.startDate, endDate: e.endDate })),
      ]),
    [calendar.items, cal.vacations, cal.exams]
  );

  // कक्षा सुरु मिति (विभागीय क्यालेन्डर > शैक्षिक वर्ष सुरु > आज)
  const anchorStartDate = useMemo(
    () => nextTeachingDay(calendar.classStart || cal.yearStart || todayIso(), offDates, calendar.weeklyOff),
    [calendar.classStart, cal.yearStart, offDates, calendar.weeklyOff]
  );

  // नयाँ एकाइ थप्दा अघिल्लो एकाइको अन्त्यपछिको अर्को शिक्षण दिन स्वतः सुरु मिति
  const nextUnitStartDate = useMemo(() => {
    const withEnd = plan.units.filter((u) => u.endDate).sort((a, b) => a.unitNo - b.unitNo);
    const lastEnd = withEnd[withEnd.length - 1]?.endDate;
    if (lastEnd) return nextTeachingDay(addDays(lastEnd, 1), offDates, calendar.weeklyOff);
    return anchorStartDate;
  }, [plan.units, offDates, calendar.weeklyOff, anchorStartDate]);

  /** विभागले Academic Calendar बनाएपछि सबै मस्यौदा एकाइको मिति LH र क्यालेन्डर अनुसार स्वतः मिलाउने */
  const autoScheduleAllDrafts = async (): Promise<string | null> => {
    const drafts = plan.units.filter((u) => u.status === "draft").sort((a, b) => a.unitNo - b.unitNo);
    if (!drafts.length) return null;
    const scheduled = scheduleUnitsSequentially(drafts, anchorStartDate, offDates, calendar.weeklyOff);
    for (const u of scheduled) {
      const { error } = await supabase
        .from("course_units")
        .update({ start_date: u.startDate, end_date: u.endDate })
        .eq("id", u.id);
      if (error) return error.message;
    }
    await plan.reload();
    return null;
  };

  // स्वीकृति बाँकी: Annual/Unit + Daily Lesson + Blended Plans सबै लोड गर्ने
  const reloadPending = async () => {
    if (!orgId || !canApprove) {
      setPendingItems([]);
      return;
    }
    const [uRes, lRes, bRes] = await Promise.all([
      supabase.from("course_units").select("id,title,unit_no,class_subject_id").eq("org_id", orgId).eq("status", "submitted"),
      supabase.from("lesson_plans").select("id,title,plan_date,class_subject_id").eq("org_id", orgId).eq("status", "submitted"),
      supabase.from("blended_plans").select("id,title,plan_date,class_subject_id").eq("org_id", orgId).eq("status", "submitted"),
    ]);
    const list: PendingPlanItem[] = [];
    asRows<{ id: string; title: string; unit_no: number; class_subject_id: string }>(uRes.data).forEach((u) =>
      list.push({
        id: u.id,
        table: "course_units",
        kindLabel: tx("एकाइ योजना", "Unit Plan"),
        title: `${tx("एकाइ", "Unit")} ${u.unit_no}: ${u.title}`,
        subLabel: csLabel(u.class_subject_id),
        classSubjectId: u.class_subject_id,
      })
    );
    asRows<{ id: string; title: string; plan_date: string; class_subject_id: string }>(lRes.data).forEach((l) =>
      list.push({
        id: l.id,
        table: "lesson_plans",
        kindLabel: tx("दैनिक पाठ योजना", "Daily Lesson Plan"),
        title: l.title,
        subLabel: `${csLabel(l.class_subject_id)} · ${displayDate(l.plan_date, datePref)}`,
        classSubjectId: l.class_subject_id,
      })
    );
    asRows<{ id: string; title: string; plan_date: string; class_subject_id: string }>(bRes.data).forEach((b) =>
      list.push({
        id: b.id,
        table: "blended_plans",
        kindLabel: tx("ब्लेन्डेड योजना", "Blended Plan"),
        title: b.title,
        subLabel: `${csLabel(b.class_subject_id)} · ${displayDate(b.plan_date, datePref)}`,
        classSubjectId: b.class_subject_id,
      })
    );
    setPendingItems(list);
  };

  useEffect(() => {
    void reloadPending();
  }, [orgId, canApprove, plan.units, plan.lessons, mine.items]); // eslint-disable-line react-hooks/exhaustive-deps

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
    void reloadPending();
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

  const openUnit = (u: UnitRow, edit: boolean) => setUnitModal({ id: u.id, startInEdit: edit, draft: unitToDraft(u) });
  const openLesson = (l: LessonRow, edit: boolean) => setLessonModal({ id: l.id, startInEdit: edit, draft: lessonToDraft(l) });

  function unitActions(u: UnitRow): PlanAction[] {
    const acts: PlanAction[] = [{ key: "view", label: tx("हेर्नुहोस्", "View"), onClick: () => openUnit(u, false) }];
    if (u.status === "draft") {
      acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => openUnit(u, true) });
      acts.push({
        key: "submit",
        label: tx("पेश गर्नुहोस्", "Submit"),
        onClick: () =>
          void run(
            () => plan.setStatus("course_units", u.id, "submitted"),
            tx("पेश गरियो", "Submitted"),
            { action: "submit", entityType: "course_unit", entityId: u.id, summary: "Unit submitted" }
          ),
      });
      acts.push({
        key: "delete",
        label: tx("मेटाउनुहोस्", "Delete"),
        danger: true,
        onClick: () =>
          void run(
            () => plan.remove("course_units", u.id),
            tx("मेटियो", "Deleted"),
            { action: "delete", entityType: "course_unit", entityId: u.id, summary: "Unit deleted" }
          ),
      });
    }
    if (u.status === "submitted" && canApprove) {
      acts.push({
        key: "approve",
        label: tx("स्वीकृत गर्नुहोस्", "Approve"),
        onClick: () =>
          void run(
            () => plan.setStatus("course_units", u.id, "approved"),
            tx("स्वीकृत भयो", "Approved"),
            { action: "approve", entityType: "course_unit", entityId: u.id, summary: "Unit approved" }
          ),
      });
    }
    return acts;
  }

  function lessonActions(l: LessonRow): PlanAction[] {
    const acts: PlanAction[] = [{ key: "view", label: tx("हेर्नुहोस्", "View"), onClick: () => openLesson(l, false) }];
    if (l.status === "draft") {
      acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => openLesson(l, true) });
      acts.push({
        key: "submit",
        label: tx("पेश गर्नुहोस्", "Submit"),
        onClick: () =>
          void run(
            () => plan.setStatus("lesson_plans", l.id, "submitted"),
            tx("पेश गरियो", "Submitted"),
            { action: "submit", entityType: "lesson_plan", entityId: l.id, summary: "Lesson plan submitted" }
          ),
      });
      acts.push({
        key: "delete",
        label: tx("मेटाउनुहोस्", "Delete"),
        danger: true,
        onClick: () =>
          void run(
            () => plan.remove("lesson_plans", l.id),
            tx("मेटियो", "Deleted"),
            { action: "delete", entityType: "lesson_plan", entityId: l.id, summary: "Lesson plan deleted" }
          ),
      });
    }
    if (l.status === "submitted" && canApprove) {
      acts.push({
        key: "approve",
        label: tx("स्वीकृत गर्नुहोस्", "Approve"),
        onClick: () =>
          void run(
            () => plan.setStatus("lesson_plans", l.id, "approved"),
            tx("स्वीकृत भयो", "Approved"),
            { action: "approve", entityType: "lesson_plan", entityId: l.id, summary: "Lesson plan approved" }
          ),
      });
    }
    return acts;
  }

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plan.units.filter((u) => !q || u.title.toLowerCase().includes(q) || u.topics.toLowerCase().includes(q));
  }, [plan.units, search]);

  const filteredLessons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plan.lessons.filter((l) => !q || l.title.toLowerCase().includes(q) || l.objectives.toLowerCase().includes(q));
  }, [plan.lessons, search]);

  const unitRowsMobile: PlanRow[] = filteredUnits.map((u) => ({
    id: u.id,
    kind: "unit",
    title: `${tx("एकाइ", "Unit")} ${u.unitNo}: ${u.title}`,
    dateLabel: u.startDate ? `${displayDate(u.startDate, datePref)}${u.endDate ? ` – ${displayDate(u.endDate, datePref)}` : ""}` : "—",
    lh: u.plannedLh,
    status: u.status,
    actions: unitActions(u),
  }));

  const lessonRowsMobile: PlanRow[] = filteredLessons.map((l) => ({
    id: l.id,
    kind: "lesson",
    title: l.title,
    dateLabel: displayDate(l.planDate, datePref),
    lh: l.lh,
    status: l.status,
    actions: lessonActions(l),
  }));

  const saveUnit = async (): Promise<boolean> => {
    if (!unitModal) return false;
    const parsed = unitSchema.safeParse(unitModal.draft);
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setUnitErr(found);
    if (Object.keys(found).length > 0) return false;
    setBusy(true);
    const err = await plan.saveUnit(unitModal.draft, unitModal.id);
    setBusy(false);
    if (err) { toast.error(errText(err)); return false; }
    toast.success(tx("एकाइ योजना सेभ भयो", "Unit plan saved"));
    void logAudit({
      action: unitModal.id ? "update" : "create",
      entityType: "course_unit",
      entityId: unitModal.id,
      summary: `Unit ${unitModal.draft.unitNo} ${unitModal.id ? "updated" : "created"}`,
    });
    setUnitModal(null);
    return true;
  };

  const saveLesson = async (): Promise<boolean> => {
    if (!lessonModal) return false;
    const parsed = lessonSchema.safeParse(lessonModal.draft);
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setLessonErr(found);
    if (Object.keys(found).length > 0) return false;
    setBusy(true);
    const err = await plan.saveLesson({ ...lessonModal.draft, steps: cleanSteps(lessonModal.draft.steps) }, lessonModal.id);
    setBusy(false);
    if (err) { toast.error(errText(err)); return false; }
    toast.success(tx("दैनिक पाठ योजना सेभ भयो", "Lesson plan saved"));
    void logAudit({
      action: lessonModal.id ? "update" : "create",
      entityType: "lesson_plan",
      entityId: lessonModal.id,
      summary: `Lesson plan ${lessonModal.id ? "updated" : "created"}`,
    });
    setLessonModal(null);
    return true;
  };

  const approvePendingItem = async (item: PendingPlanItem, nextStatus: PlanStatus) => {
    setBusy(true);
    const extra = nextStatus === "approved" ? { approved_at: new Date().toISOString(), approved_by: plan.userId } : {};
    const { error } = await supabase.from(item.table).update({ status: nextStatus, ...extra }).eq("id", item.id);
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(nextStatus === "approved" ? tx("स्वीकृत भयो", "Approved") : tx("मस्यौदामा फिर्ता पठाइयो", "Returned to draft"));
    await Promise.all([plan.reload(), reloadPending()]);
  };

  const annualExport = (withCal: boolean): ExportTable => ({
    title: tx("वार्षिक शिक्षण योजना", "Annual teaching plan"),
    campus: campusName,
    meta: [
      [tx("ठेगाना", "Address"), campusAddress || "—"],
      [tx("कक्षा-विषय", "Class-subject"), csLabel(csId)],
      [tx("शिक्षक", "Teacher"), sign.teacher],
      [tx("कुल LH", "Total LH"), String(selected?.totalLh ?? 0)],
    ],
    headers: ["S.N.", tx("एकाइ", "Unit"), tx("मुख्य विषयवस्तु", "Main topics"), "LH", tx("अवधि", "Duration"), tx("विधि र सामग्री", "Methods & materials"), tx("मूल्याङ्कन", "Assessment")],
    rows: plan.units.map((u, i) => [
      i + 1,
      u.title,
      u.topics || "—",
      u.plannedLh,
      [u.startDate ? displayDate(u.startDate, datePref) : "", u.endDate ? displayDate(u.endDate, datePref) : ""].filter(Boolean).join(" – ") || "—",
      [u.methods, u.materials].filter(Boolean).join(" / ") || "—",
      u.assessment || "—",
    ]),
    footer: withCal
      ? calendar.items
          .map((c) => `${pick(c.title, c.title_en ?? null)}: ${c.start_date ? displayDate(c.start_date, datePref) : "—"}`)
          .join("  |  ")
      : undefined,
    signatures: [
      { role: tx("विषय शिक्षक", "Subject Teacher"), name: sign.teacher },
      { role: tx("विभागीय प्रमुख", "Head of Department"), name: sign.hod },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: sign.chief },
    ],
  });

  const draftUnitsCount = plan.units.filter((u) => u.status === "draft").length;
  const unitModalRec = unitModal?.id ? plan.units.find((u) => u.id === unitModal.id) ?? null : null;
  const lessonModalRec = lessonModal?.id ? plan.lessons.find((l) => l.id === lessonModal.id) ?? null : null;

  return (
    <div className="space-y-5">
      {/* Header: माथि केवल + Add बटन र छेउमा सानो तीन थोप्ला (View, Upload, Copy, Auto-Fill, Submit) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tab === "units"
              ? tx("वार्षिक / एकाइ योजना", "Annual / Unit Plan")
              : tab === "lessons"
                ? tx("दैनिक पाठ योजना", "Daily Lesson Plan")
                : tab === "blended"
                  ? tx("ब्लेन्डेड पाठ योजना", "Blended Lesson Plan")
                  : tx("योजना स्वीकृति", "Plan Approvals")}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {tab === "units"
              ? tx("विषय छान्नुहोस् र एकाइ योजना भर्नुहोस्। अन्य अप्सनहरू दायाँको तीन थोप्लामा छन्।", "Select a subject and manage unit plans. Extra actions are in the menu beside Add.")
              : tab === "lessons"
                ? tx("दैनिक कक्षाको पाठ योजना तयार र व्यवस्थापन गर्नुहोस्।", "Prepare and manage daily lesson plans.")
                : tab === "blended"
                  ? tx("अनलाइन र कक्षाकोठा मिश्रित (Blended) शिक्षण योजना व्यवस्थापन गर्नुहोस्।", "Manage online and classroom blended lesson plans.")
                  : tx("शिक्षकहरूले पेस गरेका योजनाहरू समीक्षा र स्वीकृत गर्नुहोस्।", "Review and approve submitted teaching plans.")}
          </p>
        </div>

        {csId && (tab === "units" || tab === "lessons") && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                tab === "lessons"
                  ? setLessonModal({ id: null, draft: emptyLesson(), startInEdit: true })
                  : setUnitModal({ id: null, draft: emptyUnit(plan.units.length + 1, nextUnitStartDate), startInEdit: true })
              }
              className="btn inline-flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tab === "lessons" ? tx("नयाँ पाठ योजना", "Add Lesson") : tx("नयाँ एकाइ थप्नुहोस्", "Add New")}
            </button>

            {tab === "units" && (
              <div ref={actionsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setActionsMenuOpen((o) => !o)}
                  aria-label={tx("थप कार्यहरू", "More actions")}
                  aria-expanded={actionsMenuOpen}
                  className="btn-ghost inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 p-0 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <MoreVertical className="h-4 w-4" aria-hidden="true" />
                </button>

                {actionsMenuOpen && (
                  <div className="absolute right-0 z-40 mt-1.5 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <button
                      type="button"
                      disabled={plan.units.length === 0}
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setAnnualOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-45 dark:text-slate-200 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-300"
                    >
                      <Eye className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      {tx("वार्षिक योजना हेर्नुहोस् / प्रिन्ट", "View / Print Annual Plan")}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setExcelOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-700 dark:text-slate-200 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300"
                    >
                      <Upload className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      {tx("Excel बाट अपलोड", "Upload from Excel")}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        setCopyOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-violet-50 hover:text-violet-700 dark:text-slate-200 dark:hover:bg-violet-950/40 dark:hover:text-violet-300"
                    >
                      <Copy className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                      {tx("अघिल्लो वर्षबाट सार्नुहोस्", "Copy Previous Year")}
                    </button>

                    {draftUnitsCount > 0 && (
                      <>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            void run(
                              () => autoScheduleAllDrafts(),
                              tx("क्यालेन्डर अनुसार सबै एकाइको मिति स्वतः मिलाइयो", "Auto-filled all unit dates from calendar")
                            );
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-sky-50 hover:text-sky-700 dark:text-slate-200 dark:hover:bg-sky-950/40 dark:hover:text-sky-300"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                          {tx("क्यालेन्डर अनुसार मिति भर्नुहोस्", "Auto-Fill Dates from Calendar")}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            void run(
                              () => plan.submitAllDraftUnits(),
                              tx("वार्षिक योजना स्वीकृतिका लागि पेस गरियो", "Annual plan submitted for approval")
                            );
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Send className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                            {tx("स्वीकृतिका लागि पेस", "Submit for Approval")}
                          </span>
                          <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                            {draftUnitsCount}
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {mine.error && <p role="alert" className="body-text text-rose-600">{mine.error}</p>}

      {/* विषय चयन पट्टी: Admin का लागि Department -> Program -> Subject; Teacher का लागि सिधै विषय (Faculty/Program स्वतः) */}
      {tab !== "approve" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className={`grid gap-3 ${isAdminOrHod ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2"}`}>
            {isAdminOrHod && (
              <>
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">{tx("विभाग / संकाय", "Department / Faculty")}</span>
                  <select
                    className="field text-sm"
                    value={deptFilter}
                    onChange={(e) => {
                      setDeptFilter(e.target.value);
                      setProgFilter("");
                      setCsId("");
                    }}
                  >
                    <option value="">{tx("सबै विभाग", "All departments")}</option>
                    {deptOptions.map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">{tx("कार्यक्रम", "Program")}</span>
                  <select
                    className="field text-sm"
                    value={progFilter}
                    onChange={(e) => {
                      setProgFilter(e.target.value);
                      setCsId("");
                    }}
                  >
                    <option value="">{tx("सबै कार्यक्रम", "All programs")}</option>
                    {progOptions.map(([id, label]) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">{tx("विषय छान्नुहोस् *", "Select Subject *")}</span>
              <select className="field text-sm" value={csId} onChange={(e) => setCsId(e.target.value)}>
                <option value="">{tx("कक्षा-विषय छान्नुहोस्…", "Select class-subject…")}</option>
                {filteredSubjects.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pick(c.classNameNe, c.classNameEn)} · {pick(c.subjectNameNe, c.subjectNameEn)}
                    {isAdminOrHod && c.teacherName ? ` (${c.teacherName})` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs">
              <span className="mb-1 block font-semibold text-slate-600 dark:text-slate-300">{tx("खोज्नुहोस्", "Search")}</span>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  className="field pl-9 text-sm"
                  placeholder={tx("एकाइ वा शीर्षक खोज्नुहोस्…", "Search unit or title…")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </label>
          </div>

          {/* Teacher / Selected subject default Faculty & Program badges */}
          {selected && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                {pick(selected.departmentNameNe, selected.departmentNameEn)}
              </span>
              {selected.programNameNe && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 font-semibold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                  {pick(selected.programNameNe, selected.programNameEn)}
                </span>
              )}
              {selected.teacherName && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {tx("शिक्षक", "Teacher")}: {selected.teacherName}
                </span>
              )}
              {cal.yearName && (
                <span className="ml-auto text-slate-500 dark:text-slate-400">
                  {tx("शैक्षिक वर्ष", "Academic Year")}: <b>{cal.yearName}</b>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* आकर्षक Persisted Entry Workspace (Unit Plan) — Save वा Cancel नगरेसम्म रहिरहन्छ + Side Academic Calendar */}
      {tab === "units" && csId && unitModal && unitModal.startInEdit && (
        <div className="overflow-hidden rounded-2xl border-2 border-indigo-200 bg-white shadow-lg dark:border-indigo-500/40 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
            <div>
              <h2 className="text-base font-bold">
                {unitModal.id ? tx("एकाइ योजना सम्पादन गर्नुहोस्", "Edit Unit Plan") : tx("नयाँ एकाइ योजना भर्नुहोस्", "Add New Unit Plan")}
              </h2>
              <p className="text-xs text-indigo-100">
                {csLabel(csId)} · {tx("सेभ वा रद्द नगरेसम्म विवरण सुरक्षित रहन्छ।", "Data stays saved until you Save or Cancel.")}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25">
                <input
                  type="checkbox"
                  checked={showCalSide}
                  onChange={(e) => setShowCalSide(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-white/50 text-indigo-600"
                />
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("शैक्षिक क्यालेन्डर हेर्नुहोस्", "View Academic Calendar")}
              </label>
              <button type="button" onClick={() => setUnitModal(null)} className="rounded-lg p-1 text-white/85 hover:bg-white/15 hover:text-white" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className={`grid gap-5 p-5 ${showCalSide ? "lg:grid-cols-3" : "grid-cols-1"}`}>
            <div className={showCalSide ? "lg:col-span-2" : ""}>
              <UnitFormFields d={unitModal.draft} set={(nd) => setUnitModal({ ...unitModal, draft: nd })} errors={unitErr} offDates={offDates} weeklyOff={calendar.weeklyOff} defaultStartDate={nextUnitStartDate} />
            </div>
            {showCalSide && <CompactCalendarPanel items={calendar.items} state={calendar.state} datePref={datePref} />}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/50">
            <button type="button" className="btn-ghost" onClick={() => setUnitModal(null)} disabled={busy}>
              {tx("रद्द", "Cancel")}
            </button>
            <button type="button" className="btn inline-flex items-center gap-1.5" onClick={() => void saveUnit()} disabled={busy}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {busy ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save Unit")}
            </button>
          </div>
        </div>
      )}

      {/* आकर्षक Persisted Entry Workspace (Daily Lesson Plan) — Side Academic Calendar सहित */}
      {tab === "lessons" && csId && lessonModal && lessonModal.startInEdit && (
        <div className="overflow-hidden rounded-2xl border-2 border-indigo-200 bg-white shadow-lg dark:border-indigo-500/40 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
            <div>
              <h2 className="text-base font-bold">
                {lessonModal.id ? tx("दैनिक पाठ योजना सम्पादन", "Edit Daily Lesson Plan") : tx("नयाँ दैनिक पाठ योजना भर्नुहोस्", "Add New Daily Lesson Plan")}
              </h2>
              <p className="text-xs text-indigo-100">{csLabel(csId)}</p>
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
              <button type="button" onClick={() => setLessonModal(null)} className="rounded-lg p-1 text-white/85 hover:bg-white/15 hover:text-white" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className={`grid gap-5 p-5 ${showCalSide ? "lg:grid-cols-3" : "grid-cols-1"}`}>
            <div className={showCalSide ? "lg:col-span-2" : ""}>
              <LessonFormFields d={lessonModal.draft} set={(nd) => setLessonModal({ ...lessonModal, draft: nd })} units={plan.units} errors={lessonErr} />
            </div>
            {showCalSide && <CompactCalendarPanel items={calendar.items} state={calendar.state} datePref={datePref} />}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/50">
            <button type="button" className="btn-ghost" onClick={() => setLessonModal(null)} disabled={busy}>
              {tx("रद्द", "Cancel")}
            </button>
            <button type="button" className="btn inline-flex items-center gap-1.5" onClick={() => void saveLesson()} disabled={busy}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {busy ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save Lesson Plan")}
            </button>
          </div>
        </div>
      )}

      {/* फारामको तल: पहिले भरेका एकाइहरूको सम्पूर्ण विवरण सहितको तेर्सो तालिका */}
      {tab === "units" && csId && (
        <section className="space-y-3">
          {filteredUnits.length === 0 && !plan.loading && (
            <div className="card flex flex-col items-center gap-3 py-12 text-center">
              <p className="card-title">{tx("अहिलेसम्म कुनै एकाइ योजना छैन", "No unit plans yet")}</p>
              <p className="helper max-w-xs">{tx("माथिको \"नयाँ एकाइ थप्नुहोस्\" वा \"Excel अपलोड\" बटन प्रयोग गर्नुहोस्।", "Use \"Add Unit\" or \"Upload Excel\" above to get started.")}</p>
            </div>
          )}

          {filteredUnits.length > 0 && (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 md:block">
                <table className="tbl text-sm">
                  <thead>
                    <tr>
                      <th className="w-14">{tx("एकाइ", "Unit")}</th>
                      <th>{tx("शीर्षक", "Title")}</th>
                      <th>{tx("मुख्य विषयवस्तु", "Main Topics")}</th>
                      <th className="text-right">LH</th>
                      <th className="whitespace-nowrap">{tx("अवधि", "Duration")}</th>
                      <th>{tx("विधि र सामग्री", "Methods & Materials")}</th>
                      <th>{tx("मूल्याङ्कन", "Assessment")}</th>
                      <th>{tx("स्थिति", "Status")}</th>
                      <th className="text-right">{tx("कार्य", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUnits.map((u) => (
                      <tr
                        key={u.id}
                        onDoubleClick={() => openUnit(u, false)}
                        title={tx("हेर्न डबल-क्लिक गर्नुहोस्", "Double-click to view")}
                        className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/60"
                      >
                        <td className="num font-bold text-indigo-700 dark:text-indigo-300">#{u.unitNo}</td>
                        <td className="min-w-[10rem] font-semibold text-slate-900 dark:text-slate-100">{u.title}</td>
                        <td className="max-w-xs whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{u.topics || "—"}</td>
                        <td className="num text-right font-semibold">{u.plannedLh}</td>
                        <td className="num whitespace-nowrap text-xs">
                          {u.startDate ? displayDate(u.startDate, datePref) : "—"}
                          {u.endDate ? ` – ${displayDate(u.endDate, datePref)}` : ""}
                        </td>
                        <td className="max-w-[12rem] whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                          {[u.methods, u.materials].filter(Boolean).join(" / ") || "—"}
                        </td>
                        <td className="max-w-[10rem] whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{u.assessment || "—"}</td>
                        <td><PlanStatusBadge status={u.status} /></td>
                        <td onDoubleClick={(e) => e.stopPropagation()} className="whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            {unitActions(u).map((a) => (
                              <button
                                key={a.key}
                                type="button"
                                onClick={a.onClick}
                                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                                  a.danger
                                    ? "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                                    : "text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                                }`}
                              >
                                {a.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PlanCardMobile rows={unitRowsMobile} onOpen={(r) => openUnit(plan.units.find((u) => u.id === r.id)!, false)} />
            </>
          )}
        </section>
      )}

      {/* दैनिक पाठ योजनाको तेर्सो तालिका */}
      {tab === "lessons" && csId && (
        <section className="space-y-3">
          {filteredLessons.length === 0 && !plan.loading && (
            <div className="card flex flex-col items-center gap-3 py-12 text-center">
              <p className="card-title">{tx("अहिलेसम्म कुनै पाठ योजना छैन", "No lesson plans yet")}</p>
              <p className="helper max-w-xs">{tx("माथिको \"नयाँ पाठ योजना\" बटनबाट सुरु गर्नुहोस्।", "Click \"New Lesson Plan\" above to add one.")}</p>
            </div>
          )}

          {filteredLessons.length > 0 && (
            <>
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900 md:block">
                <table className="tbl text-sm">
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">{tx("मिति", "Date")}</th>
                      <th>{tx("पाठको शीर्षक", "Lesson Title")}</th>
                      <th>{tx("उद्देश्य", "Objectives")}</th>
                      <th className="text-right">LH</th>
                      <th>{tx("सामग्री", "Resources")}</th>
                      <th>{tx("मूल्याङ्कन", "Assessment")}</th>
                      <th>{tx("स्थिति", "Status")}</th>
                      <th className="text-right">{tx("कार्य", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLessons.map((l) => (
                      <tr
                        key={l.id}
                        onDoubleClick={() => openLesson(l, false)}
                        title={tx("हेर्न डबल-क्लिक गर्नुहोस्", "Double-click to view")}
                        className="cursor-pointer hover:bg-indigo-50/40 dark:hover:bg-slate-800/60"
                      >
                        <td className="num whitespace-nowrap text-xs">{displayDate(l.planDate, datePref)}</td>
                        <td className="font-semibold text-slate-900 dark:text-slate-100">{l.title}</td>
                        <td className="max-w-xs truncate text-xs text-slate-600 dark:text-slate-300">{l.objectives || "—"}</td>
                        <td className="num text-right font-semibold">{l.lh}</td>
                        <td className="max-w-[10rem] truncate text-xs text-slate-600 dark:text-slate-300">{l.resources || "—"}</td>
                        <td className="max-w-[10rem] truncate text-xs text-slate-600 dark:text-slate-300">{l.assessment || "—"}</td>
                        <td><PlanStatusBadge status={l.status} /></td>
                        <td onDoubleClick={(e) => e.stopPropagation()} className="whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            {lessonActions(l).map((a) => (
                              <button
                                key={a.key}
                                type="button"
                                onClick={a.onClick}
                                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                                  a.danger
                                    ? "text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                                    : "text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/50"
                                }`}
                              >
                                {a.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <PlanCardMobile rows={lessonRowsMobile} onOpen={(r) => openLesson(plan.lessons.find((l) => l.id === r.id)!, false)} />
            </>
          )}
        </section>
      )}

      {/* Blended Tab */}
      {tab === "blended" && csId && (
        <BlendedTab
          csId={csId}
          csLabel={csLabel(csId)}
          campusName={campusName}
          units={plan.units}
          calendarItems={calendar.items}
          calendarState={calendar.state}
          canApprove={canApprove}
          search={search}
        />
      )}

      {/* Annual Plan View Modal (Print / Word / Excel यहाँ भित्र मात्र) */}
      {annualOpen && csId && (
        <RecordModal
          open
          title={tx("वार्षिक शिक्षण योजना", "Annual Teaching Plan")}
          onClose={() => setAnnualOpen(false)}
          viewContent={
            <AnnualPlanDocument
              affiliated={campusAffiliated}
              campusName={campusName}
              campusAddress={campusAddress}
              departmentName={selected ? pick(selected.departmentNameNe, selected.departmentNameEn) : ""}
              programName={selected?.programNameNe ? pick(selected.programNameNe, selected.programNameEn) : ""}
              title={`${csLabel(csId)}${cal.yearName ? ` (${cal.yearName})` : ""}`}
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
              onSubmitAll={
                draftUnitsCount > 0
                  ? () =>
                      void run(
                        () => plan.submitAllDraftUnits(),
                        tx("वार्षिक योजना स्वीकृतिका लागि पेस गरियो", "Annual plan submitted for approval")
                      )
                  : undefined
              }
              submitting={busy}
            />
          }
        />
      )}

      {/* Excel Upload Modal */}
      <PlanExcelImportModal
        open={excelOpen}
        startUnitNo={plan.units.length + 1}
        subjectLabel={csLabel(csId)}
        onClose={() => setExcelOpen(false)}
        onImport={(rows) =>
          run(
            () => plan.bulkInsertUnits(rows),
            tx(`${rows.length} एकाइ सफलतापूर्वक आयात गरियो`, `Imported ${rows.length} units successfully`)
          )
        }
      />

      {/* Copy Previous Year Annual Plan Modal */}
      <CopyPreviousPlanModal
        open={copyOpen}
        currentCsId={csId}
        currentSubjectLabel={csLabel(csId)}
        defaultStartDate={anchorStartDate}
        offDates={offDates}
        weeklyOff={calendar.weeklyOff}
        onClose={() => setCopyOpen(false)}
        onCopy={(rows) =>
          run(
            () => plan.bulkInsertUnits(rows),
            tx(`अघिल्लो वर्षबाट ${rows.length} एकाइ सफलतापूर्वक सारियो`, `Copied ${rows.length} units from previous year`)
          )
        }
      />

      {/* Approvals Tab (Department Head / Admin) */}
      {tab === "approve" && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{tx("स्वीकृति बाँकी योजनाहरू", "Plans Waiting for Approval")}</h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              {pendingItems.length}
            </span>
          </div>
          {pendingItems.length === 0 && (
            <div className="card py-12 text-center">
              <p className="card-title">{tx("स्वीकृति बाँकी छैन", "Nothing waiting for approval")}</p>
            </div>
          )}
          <ul className="space-y-2.5">
            {pendingItems.map((item) => (
              <li
                key={`${item.table}-${item.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {item.kindLabel}
                    </span>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{item.title}</p>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.subLabel}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void approvePendingItem(item, "draft")}
                    className="btn-ghost inline-flex items-center gap-1 text-xs text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("फिर्ता पठाउनुहोस्", "Return")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void approvePendingItem(item, "approved")}
                    className="btn inline-flex items-center gap-1 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("स्वीकृत गर्नुहोस्", "Approve")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Unit View Modal (View-only Export inside modal) */}
      {unitModal && !unitModal.startInEdit && unitModalRec && (
        <RecordModal
          open
          startInEdit={false}
          title={`${tx("एकाइ", "Unit")} ${unitModal.draft.unitNo}: ${unitModal.draft.title}`}
          onClose={() => setUnitModal(null)}
          viewContent={<UnitView d={unitModal.draft} status={unitModalRec.status} datePref={datePref} />}
          editContent={<UnitFormFields d={unitModal.draft} set={(nd) => setUnitModal({ ...unitModal, draft: nd })} errors={unitErr} offDates={offDates} weeklyOff={calendar.weeklyOff} defaultStartDate={nextUnitStartDate} />}
          canEdit={unitModalRec.status === "draft"}
          canDelete={unitModalRec.status === "draft"}
          onDelete={() => {
            setUnitModal(null);
            void run(() => plan.remove("course_units", unitModalRec.id), tx("मेटियो", "Deleted"), { action: "delete", entityType: "course_unit", entityId: unitModalRec.id, summary: "Unit deleted" });
          }}
          onSave={saveUnit}
          onCancel={() => setUnitModal(null)}
          exportTable={unitExport(unitModal.draft, unitModalRec.status, exportCtx)}
          exportName={`unit-${unitModal.draft.unitNo}`}
        />
      )}

      {/* Lesson View Modal (View-only Export inside modal) */}
      {lessonModal && !lessonModal.startInEdit && lessonModalRec && (
        <RecordModal
          open
          startInEdit={false}
          title={lessonModal.draft.title}
          onClose={() => setLessonModal(null)}
          viewContent={<LessonView d={lessonModal.draft} status={lessonModalRec.status} steps={lessonModal.draft.steps.split("\n").map((x) => x.trim()).filter(Boolean)} datePref={datePref} />}
          editContent={<LessonFormFields d={lessonModal.draft} set={(nd) => setLessonModal({ ...lessonModal, draft: nd })} units={plan.units} errors={lessonErr} />}
          canEdit={lessonModalRec.status === "draft"}
          canDelete={lessonModalRec.status === "draft"}
          onDelete={() => {
            setLessonModal(null);
            void run(() => plan.remove("lesson_plans", lessonModalRec.id), tx("मेटियो", "Deleted"), { action: "delete", entityType: "lesson_plan", entityId: lessonModalRec.id, summary: "Lesson plan deleted" });
          }}
          onSave={saveLesson}
          onCancel={() => setLessonModal(null)}
          exportTable={lessonExport(lessonModal.draft, lessonModalRec.status, lessonModal.draft.steps.split("\n").map((x) => x.trim()).filter(Boolean), exportCtx)}
          exportName={`lesson-${lessonModal.draft.planDate}`}
        />
      )}

      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white shadow-lg md:bottom-6">{tx("कार्य हुँदैछ…", "Working…")}</div>}
    </div>
  );
}
