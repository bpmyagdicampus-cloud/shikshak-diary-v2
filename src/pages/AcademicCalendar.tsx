import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  List,
  Pencil,
  Plus,
  Search,
  Settings2,
  Trash2,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { todayIso, weekdayOf, type CalEvent } from "../lib/calendarDays";
import BsDateInput from "../components/common/BsDateInput";
import RecordModal from "../components/common/RecordModal";
import { usePersistedModal } from "../hooks/usePersistedModal";
import CalendarGrid from "../components/calendar/CalendarGrid";
import AcademicCalendarMatrix, { type HolidayRange, type MatrixCalendarItem } from "../components/calendar/AcademicCalendarMatrix";
import ItemTypesModal, { DEFAULT_DEPT_ITEM_TYPES, type DeptItemType } from "../components/calendar/ItemTypesModal";

type ItemType = string;
type ViewMode = "list" | "calendar" | "report";

interface Dept { id: string; name: string; name_en: string | null }
interface YearOpt { id: string; name: string; is_active: boolean; calendar_system: "bs" | "ad"; start_date?: string | null; end_date?: string | null }
interface ClassOpt { id: string; name: string; name_en: string | null; department_id: string | null }
interface Header {
  id: string;
  classStart: string;
  classEnd: string;
  totalWorkingDays: number | null;
  totalTeachingDays: number | null;
  status: "draft" | "published";
  notes: string;
}
interface Item {
  id: string;
  itemType: ItemType;
  title: string;
  titleEn: string;
  classId: string | null;
  startDate: string | null;
  endDate: string | null;
  isTba: boolean;
  tbaText: string;
  showOnHome: boolean;
  notes: string;
}

interface HeaderRaw {
  id: string;
  class_start: string | null;
  class_end: string | null;
  total_working_days: number | null;
  total_teaching_days: number | null;
  status: "draft" | "published";
  notes: string;
}
interface ItemRaw {
  id: string;
  item_type: ItemType;
  title: string;
  title_en?: string | null;
  class_id?: string | null;
  start_date: string | null;
  end_date: string | null;
  is_tba?: boolean | null;
  tba_text?: string | null;
  show_on_home?: boolean | null;
  notes: string;
}
interface CampusEventRaw {
  id: string;
  title: string;
  title_en?: string | null;
  notes?: string | null;
  event_type: string | null;
  start_date: string;
  end_date: string | null;
  teaching_off: boolean | null;
  campus_open: boolean | null;
}

interface ItemDraft {
  itemType: ItemType;
  title: string;
  titleEn: string;
  classId: string;
  isTba: boolean;
  tbaText: string;
  startDate: string;
  endDate: string;
  showOnHome: boolean;
  notes: string;
}

interface EventModalState {
  open: boolean;
  mode: "create" | "edit" | "view";
  editingId: string | null;
  draft: ItemDraft;
}

const emptyItem = (defaultClassId = ""): ItemDraft => ({
  itemType: "internal_exam",
  title: "",
  titleEn: "",
  classId: defaultClassId,
  isTba: false,
  tbaText: "",
  startDate: todayIso(),
  endDate: todayIso(),
  showOnHome: true,
  notes: "",
});

const itemToDraft = (it: Item): ItemDraft => ({
  itemType: it.itemType,
  title: it.title,
  titleEn: it.titleEn,
  classId: it.classId ?? "",
  isTba: it.isTba,
  tbaText: it.tbaText,
  startDate: it.startDate ?? todayIso(),
  endDate: it.endDate ?? it.startDate ?? todayIso(),
  showOnHome: it.showOnHome,
  notes: it.notes,
});

const TYPE_BADGE: Record<string, string> = {
  internal_exam: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
  result_publish: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
  winter_vacation: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800",
  summer_vacation: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800",
  class_start: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
  class_end: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800",
};

export default function AcademicCalendar() {
  const { tx, pick } = useT();
  const { can, orgOptions } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const memberships = useAuthStore((s) => s.memberships);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const [years, setYears] = useState<YearOpt[]>([]);
  const [yearId, setYearId] = useState("");
  const [depts, setDepts] = useState<Dept[]>([]);
  const [deptId, setDeptId] = useState("");
  const [classes, setClasses] = useState<ClassOpt[]>([]);
  const [classId, setClassId] = useState("");
  const [weeklyOffDays, setWeeklyOffDays] = useState<number[]>([6]);
  const [campusRaw, setCampusRaw] = useState<CampusEventRaw[]>([]);
  const [header, setHeader] = useState<Header | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [itemTypes, setItemTypes] = useState<DeptItemType[]>(DEFAULT_DEPT_ITEM_TYPES);
  const [typesOpen, setTypesOpen] = useState(false);

  const [summaryModalOpen, setSummaryModalOpen] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState<Header | null>(null);

  const [eventModal, setEventModal] = useState<EventModalState>({
    open: false,
    mode: "create",
    editingId: null,
    draft: emptyItem(""),
  });
  const [initialDraft, setInitialDraft] = useState<ItemDraft>(() => emptyItem(""));

  const restoreEventModal = useCallback((v: EventModalState | null) => {
    if (v) setEventModal(v);
  }, []);
  const isNewEventModal = useCallback((v: EventModalState) => v.open && v.mode === "create", []);

  usePersistedModal<EventModalState>(
    "academic-calendar:event-form",
    eventModal.open ? eventModal : null,
    restoreEventModal,
    isNewEventModal
  );

  const myDeptIds = useMemo(
    () => memberships.filter((m) => m.campusId === orgId && m.departmentId).map((m) => m.departmentId as string),
    [memberships, orgId]
  );
  const canEdit = can.campusAdmin || (can.deptHead && myDeptIds.includes(deptId));

  const typeLabel = (t: ItemType): string => {
    const found = itemTypes.find((x) => x.code === t);
    if (found) return pick(found.ne, found.en);
    const def = DEFAULT_DEPT_ITEM_TYPES.find((x) => x.code === t);
    if (def) return pick(def.ne, def.en);
    return t;
  };

  const weekdayName = (iso: string): string => {
    const dow = weekdayOf(iso);
    const names = [
      tx("आइतबार", "Sun"),
      tx("सोमबार", "Mon"),
      tx("मंगलबार", "Tue"),
      tx("बुधबार", "Wed"),
      tx("बिहीबार", "Thu"),
      tx("शुक्रबार", "Fri"),
      tx("शनिबार", "Sat"),
    ];
    return names[dow] ?? "";
  };

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const [y, d] = await Promise.all([
        supabase.from("academic_years").select("id,name,is_active,calendar_system,start_date,end_date").eq("org_id", orgId).is("archived_at", null).order("start_date", { ascending: false }),
        supabase.from("departments").select("id,name,name_en").eq("org_id", orgId).is("archived_at", null).order("name"),
      ]);
      if (y.error) toast.error(y.error.message);
      if (d.error) toast.error(d.error.message);
      const ys = asRows<YearOpt>(y.data);
      setYears(ys);
      setYearId((cur) => cur || ys.find((x) => x.is_active)?.id || ys[0]?.id || "");
      const allDepts = asRows<Dept>(d.data);
      setDepts(can.campusAdmin ? allDepts : allDepts.filter((x) => myDeptIds.includes(x.id)));
    })();
  }, [orgId, can.campusAdmin, myDeptIds]);

  useEffect(() => {
    if (!deptId && depts[0]) setDeptId(depts[0].id);
  }, [depts, deptId]);

  const loadCampusAndClasses = useCallback(async () => {
    if (!orgId) return;
    const [clRes, setRes, evRes] = await Promise.all([
      supabase.from("classes").select("id,name,name_en,department_id").eq("org_id", orgId).is("archived_at", null).order("name"),
      supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle(),
      supabase.from("calendar_events").select("id,title,title_en,notes,event_type,start_date,end_date,teaching_off,campus_open").eq("org_id", orgId).eq("is_active", true).order("start_date"),
    ]);
    setClasses(asRows<ClassOpt>(clRes.data));
    const off = (setRes.data as { weekly_off_days?: number[] } | null)?.weekly_off_days;
    if (Array.isArray(off) && off.length > 0) setWeeklyOffDays(off);

    let evData = evRes.data;
    if (evRes.error) {
      const fb = await supabase
        .from("calendar_events")
        .select("id,title,notes,event_type,start_date,end_date,teaching_off,campus_open")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .order("start_date");
      evData = fb.data as typeof evData;
    }
    setCampusRaw(asRows<CampusEventRaw>(evData));
  }, [orgId]);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const res = await supabase
        .from("academic_calendar_item_types")
        .select("id,code,label_ne,label_en,sort_order")
        .eq("org_id", orgId)
        .eq("is_active", true)
        .order("sort_order");
      if (!res.error && Array.isArray(res.data) && res.data.length > 0) {
        setItemTypes(
          asRows<{ id: string; code: string; label_ne: string; label_en: string; sort_order: number }>(res.data).map((x) => ({
            id: x.id,
            code: x.code,
            ne: x.label_ne,
            en: x.label_en,
            sortOrder: x.sort_order,
          }))
        );
        return;
      }
      try {
        const raw = localStorage.getItem(`acad_cal_item_types_${orgId}`);
        if (raw) {
          const parsed = JSON.parse(raw) as DeptItemType[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setItemTypes(parsed);
            return;
          }
        }
      } catch {
        // ignore
      }
      setItemTypes(DEFAULT_DEPT_ITEM_TYPES);
    })();
  }, [orgId]);

  useEffect(() => {
    void loadCampusAndClasses();
    const onRef = () => { void loadCampusAndClasses(); };
    window.addEventListener("shikshak:calendar-updated", onRef);
    return () => window.removeEventListener("shikshak:calendar-updated", onRef);
  }, [loadCampusAndClasses]);

  const load = useCallback(async () => {
    if (!orgId || !deptId || !yearId) {
      setHeader(null);
      setItems([]);
      return;
    }
    setLoading(true);
    const h = await supabase
      .from("academic_calendars")
      .select("id,class_start,class_end,total_working_days,total_teaching_days,status,notes")
      .eq("department_id", deptId)
      .eq("academic_year_id", yearId)
      .maybeSingle();
    if (h.error) {
      toast.error(h.error.message);
      setLoading(false);
      return;
    }
    const hr = h.data as HeaderRaw | null;
    if (!hr) {
      setHeader(null);
      setItems([]);
      setLoading(false);
      return;
    }
    setHeader({
      id: hr.id,
      classStart: hr.class_start ?? "",
      classEnd: hr.class_end ?? "",
      totalWorkingDays: hr.total_working_days,
      totalTeachingDays: hr.total_teaching_days,
      status: hr.status,
      notes: hr.notes,
    });
    let it = await supabase
      .from("academic_calendar_items")
      .select("id,item_type,title,title_en,class_id,start_date,end_date,is_tba,tba_text,show_on_home,notes")
      .eq("calendar_id", hr.id)
      .order("start_date", { ascending: true, nullsFirst: false });
    if (it.error) {
      const fb = await supabase
        .from("academic_calendar_items")
        .select("id,item_type,title,start_date,end_date,notes")
        .eq("calendar_id", hr.id)
        .order("start_date");
      it = fb as typeof it;
    }
    if (it.error) toast.error(it.error.message);
    setItems(
      asRows<ItemRaw>(it.data).map((x) => ({
        id: x.id,
        itemType: x.item_type,
        title: x.title,
        titleEn: x.title_en ?? "",
        classId: x.class_id ?? null,
        startDate: x.start_date,
        endDate: x.end_date,
        isTba: Boolean(x.is_tba),
        tbaText: x.tba_text ?? "",
        showOnHome: x.show_on_home !== false,
        notes: x.notes ?? "",
      }))
    );
    setLoading(false);
  }, [orgId, deptId, yearId]);

  useEffect(() => {
    void load();
  }, [load]);

  const notifyHome = () => window.dispatchEvent(new Event("shikshak:calendar-updated"));

  const createHeader = async () => {
    if (!orgId || !deptId || !yearId) return;
    setBusy(true);
    const ok = await writeOp(
      () => supabase.from("academic_calendars").insert({ org_id: orgId, department_id: deptId, academic_year_id: yearId }),
      tx("कार्यतालिका बनाइयो", "Calendar created")
    );
    setBusy(false);
    if (ok) {
      notifyHome();
      await load();
    }
  };

  const openSummaryModal = () => {
    if (!header) return;
    setSummaryDraft({ ...header });
    setSummaryModalOpen(true);
  };

  const saveSummaryDraft = async (): Promise<boolean> => {
    if (!summaryDraft) return false;
    if (summaryDraft.classStart && summaryDraft.classEnd && summaryDraft.classEnd < summaryDraft.classStart) {
      toast.error(tx("कक्षा अन्त्य सुरुभन्दा पछि हुनुपर्छ।", "Class end must be after class start."));
      return false;
    }
    setBusy(true);
    const ok = await writeOp(
      () =>
        supabase
          .from("academic_calendars")
          .update({
            class_start: summaryDraft.classStart || null,
            class_end: summaryDraft.classEnd || null,
            total_working_days: summaryDraft.totalWorkingDays,
            total_teaching_days: summaryDraft.totalTeachingDays,
            status: summaryDraft.status,
            notes: summaryDraft.notes,
          })
          .eq("id", summaryDraft.id),
      tx("सारांश सेभ भयो", "Summary saved")
    );
    setBusy(false);
    if (ok) {
      setSummaryModalOpen(false);
      notifyHome();
      await load();
    }
    return ok;
  };

  const openCreateModal = () => {
    const fresh = emptyItem(classId);
    setInitialDraft(fresh);
    setEventModal({ open: true, mode: "create", editingId: null, draft: fresh });
  };

  const openEditModal = (it: Item) => {
    const d = itemToDraft(it);
    setInitialDraft(d);
    setEventModal({ open: true, mode: "edit", editingId: it.id, draft: d });
  };

  const openViewModal = (it: Item) => {
    const d = itemToDraft(it);
    setInitialDraft(d);
    setEventModal({ open: true, mode: "view", editingId: it.id, draft: d });
  };

  const closeEventModal = (cancelled = false) => {
    setEventModal((prev) => ({ ...prev, open: false }));
    if (cancelled) toast.info(tx("रद्द गरियो", "Cancelled"));
  };

  const isEventDirty = useMemo(() => {
    if (!eventModal.open || eventModal.mode === "view") return false;
    return JSON.stringify(eventModal.draft) !== JSON.stringify(initialDraft);
  }, [eventModal, initialDraft]);

  const isSummaryDirty = useMemo(() => {
    if (!summaryModalOpen || !summaryDraft || !header) return false;
    return JSON.stringify(summaryDraft) !== JSON.stringify(header);
  }, [summaryModalOpen, summaryDraft, header]);

  const saveItemPayload = async (draft: ItemDraft, existingId: string | null): Promise<boolean> => {
    if (!header) return false;
    const titleVal = draft.title.trim() || draft.titleEn.trim();
    if (!titleVal) {
      toast.error(tx("शीर्षक (नेपाली वा अंग्रेजी) लेख्नुहोस्।", "Enter a title (Nepali or English)."));
      return false;
    }
    if (!draft.isTba && !draft.startDate) {
      toast.error(tx("सुरु मिति छान्नुहोस् वा 'मिति फिक्स नभएको (TBA)' चिन्ह लगाउनुहोस्।", "Pick a start date or mark as TBA."));
      return false;
    }
    const endIso = draft.isTba ? null : (draft.endDate && draft.endDate >= draft.startDate ? draft.endDate : draft.startDate);
    if (!draft.isTba && draft.endDate && draft.endDate < draft.startDate) {
      toast.error(tx("अन्त्य मिति सुरुभन्दा पछि हुनुपर्छ।", "End date must be after start date."));
      return false;
    }
    const fullRow = {
      calendar_id: header.id,
      item_type: draft.itemType,
      title: titleVal,
      title_en: draft.titleEn.trim() || null,
      class_id: draft.classId || null,
      is_tba: draft.isTba,
      tba_text: draft.isTba ? draft.tbaText.trim() || null : null,
      start_date: draft.isTba ? null : draft.startDate,
      end_date: endIso,
      show_on_home: draft.isTba ? false : draft.showOnHome,
      notes: draft.notes.trim(),
    };
    const baseRow = {
      calendar_id: header.id,
      item_type: draft.itemType,
      title: titleVal,
      start_date: draft.startDate || todayIso(),
      end_date: draft.endDate || draft.startDate || todayIso(),
      notes: draft.notes.trim(),
    };
    setBusy(true);
    const ok = await writeOp(async () => {
      const res = existingId
        ? await supabase.from("academic_calendar_items").update(fullRow).eq("id", existingId)
        : await supabase.from("academic_calendar_items").insert(fullRow);
      if (res.error && /column|title_en|is_tba|class_id|show_on_home/i.test(res.error.message)) {
        return existingId
          ? supabase.from("academic_calendar_items").update(baseRow).eq("id", existingId)
          : supabase.from("academic_calendar_items").insert(baseRow);
      }
      return res;
    }, existingId ? tx("कार्यक्रम अपडेट भयो", "Event updated") : tx("कार्यक्रम थपियो", "Event added"));
    setBusy(false);
    if (ok) {
      setEventModal((prev) => ({ ...prev, open: false }));
      notifyHome();
      await load();
    }
    return ok;
  };

  const removeItem = async (id: string) => {
    if (!confirm(tx("यो प्रविष्टि मेटाउने?", "Delete this entry?"))) return;
    setBusy(true);
    await writeOp(() => supabase.from("academic_calendar_items").delete().eq("id", id), tx("मेटियो", "Deleted"));
    setBusy(false);
    notifyHome();
    await load();
  };

  const deptClasses = useMemo(() => classes.filter((c) => !c.department_id || c.department_id === deptId), [classes, deptId]);
  const selClass = deptClasses.find((c) => c.id === classId);
  const deptName = depts.find((d) => d.id === deptId);
  const selYear = years.find((y) => y.id === yearId);
  const activeOrg = orgOptions.find((o) => o.id === orgId);
  const campusDisplayName = activeOrg ? (activeOrg.name_en || activeOrg.name) : "";
  const system: "bs" | "ad" = selYear?.calendar_system === "ad" ? "ad" : "bs";

  const classLabelOf = useCallback(
    (cid: string | null) => {
      if (!cid) return tx("सबै कक्षा", "All classes");
      const c = classes.find((x) => x.id === cid);
      return c ? pick(c.name, c.name_en) : tx("कक्षा", "Class");
    },
    [classes, pick, tx]
  );

  const holidayRanges: HolidayRange[] = useMemo(
    () => campusRaw.filter((e) => e.teaching_off).map((e) => ({ start: e.start_date, end: e.end_date || e.start_date, title: e.title })),
    [campusRaw]
  );

  const visibleItems = useMemo(
    () => items.filter((it) => !classId || !it.classId || it.classId === classId),
    [items, classId]
  );

  const filteredTableItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleItems.filter((it) => {
      if (typeFilter && it.itemType !== typeFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        it.titleEn.toLowerCase().includes(q) ||
        it.notes.toLowerCase().includes(q) ||
        typeLabel(it.itemType).toLowerCase().includes(q) ||
        classLabelOf(it.classId).toLowerCase().includes(q)
      );
    });
  }, [visibleItems, searchQuery, typeFilter, classLabelOf]);

  const fixedCount = useMemo(() => visibleItems.filter((it) => !it.isTba && Boolean(it.startDate)).length, [visibleItems]);
  const tbaCount = useMemo(() => visibleItems.filter((it) => it.isTba || !it.startDate).length, [visibleItems]);

  const matrixItems: MatrixCalendarItem[] = useMemo(() => {
    const fromCampus: MatrixCalendarItem[] = campusRaw.map((e) => ({
      id: `campus_${e.id}`,
      itemType: e.teaching_off ? "winter_vacation" : (e.event_type ?? "other"),
      title: e.title,
      titleEn: e.title_en ?? e.title,
      classId: null,
      startDate: e.start_date,
      endDate: e.end_date,
      isTba: false,
      notes: e.notes ?? "",
      source: "campus",
    }));
    const fromDept: MatrixCalendarItem[] = visibleItems.map((it) => ({
      id: it.id,
      itemType: it.itemType,
      title: it.title,
      titleEn: it.titleEn || it.title,
      classId: it.classId,
      startDate: it.startDate,
      endDate: it.endDate,
      isTba: it.isTba,
      tbaText: it.tbaText,
      notes: it.notes,
      source: "dept",
    }));
    return [...fromCampus, ...fromDept];
  }, [campusRaw, visibleItems]);

  const gridEvents: CalEvent[] = useMemo(() => {
    const cEvs: CalEvent[] = campusRaw.map((e) => ({
      id: `campus_${e.id}`,
      title: pick(e.title, e.title_en ?? null),
      eventType: e.teaching_off ? "holiday" : (e.event_type ?? "event"),
      startDate: e.start_date,
      endDate: e.end_date,
      teachingOff: Boolean(e.teaching_off),
      campusOpen: Boolean(e.campus_open),
    }));
    const dEvs: CalEvent[] = visibleItems
      .filter((it) => !it.isTba && it.startDate)
      .map((it) => ({
        id: it.id,
        title: pick(it.title, it.titleEn || null),
        eventType: it.itemType === "winter_vacation" || it.itemType === "summer_vacation" ? "holiday" : it.itemType === "internal_exam" || it.itemType === "result_publish" ? "exam" : "dept",
        startDate: it.startDate as string,
        endDate: it.endDate,
        teachingOff: it.itemType === "winter_vacation" || it.itemType === "summer_vacation",
        campusOpen: false,
      }));
    return [...cEvs, ...dEvs];
  }, [campusRaw, visibleItems, pick]);

  const viewingItem = useMemo(
    () => (eventModal.editingId ? items.find((x) => x.id === eventModal.editingId) ?? null : null),
    [eventModal.editingId, items]
  );

  const eventFormFields = (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 flex items-center justify-between gap-2 font-medium text-slate-700 dark:text-slate-200">
            <span>{tx("कार्यक्रमको प्रकार", "Item type")}</span>
            <button type="button" onClick={() => setTypesOpen(true)} className="text-xs font-semibold text-brand hover:underline">
              {tx("प्रकार व्यवस्थापन", "Manage types")}
            </button>
          </span>
          <select
            className="field"
            value={eventModal.draft.itemType}
            onChange={(e) => {
              const code = e.target.value;
              const info = itemTypes.find((x) => x.code === code);
              setEventModal((prev) => ({
                ...prev,
                draft: {
                  ...prev.draft,
                  itemType: code,
                  title: prev.draft.title || (info?.ne ?? ""),
                  titleEn: prev.draft.titleEn || (info?.en ?? ""),
                },
              }));
            }}
          >
            {itemTypes.map((t) => <option key={t.code} value={t.code}>{pick(t.ne, t.en)}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{tx("कक्षा (ऐच्छिक)", "Class (optional)")}</span>
          <select
            className="field"
            value={eventModal.draft.classId}
            onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, classId: e.target.value } }))}
          >
            <option value="">{tx("सबै कक्षा", "All classes")}</option>
            {deptClasses.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{tx("शीर्षक (नेपाली) *", "Title (Nepali) *")}</span>
          <input
            className="field"
            placeholder={tx("जस्तै: प्रथम त्रैमासिक परीक्षा", "e.g. First-Term Exam (Nepali)")}
            value={eventModal.draft.title}
            onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, title: e.target.value } }))}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{tx("शीर्षक (अंग्रेजी)", "Title (English)")}</span>
          <input
            className="field"
            placeholder={tx("जस्तै: First-Term Examination", "e.g. First-Term Examination")}
            value={eventModal.draft.titleEn}
            onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, titleEn: e.target.value } }))}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-6 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/40">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={eventModal.draft.isTba}
            onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, isTba: e.target.checked } }))}
          />
          {tx("मिति फिक्स नभएको (TBA)", "Date not fixed yet (TBA)")}
        </label>
        {!eventModal.draft.isTba && (
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={eventModal.draft.showOnHome}
              onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, showOnHome: e.target.checked } }))}
            />
            {tx("होम क्यालेन्डर र आगामी कार्यक्रममा देखाउनुहोस्", "Show on Home calendar & Upcoming")}
          </label>
        )}
      </div>

      {eventModal.draft.isTba ? (
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{tx("रिपोर्टमा देखिने सूचना (TBA)", "Notice text for report (TBA)")}</span>
          <input
            className="field"
            placeholder={tx("जस्तै: त्रि.वि. सूचना अनुसार", "e.g. As per TU Notice")}
            value={eventModal.draft.tbaText}
            onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, tbaText: e.target.value } }))}
          />
        </label>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <BsDateInput
            label={tx("सुरु मिति (BS) *", "Start date (BS) *")}
            value={eventModal.draft.startDate}
            onChange={(iso) =>
              setEventModal((prev) => ({
                ...prev,
                draft: {
                  ...prev.draft,
                  startDate: iso,
                  endDate: !prev.draft.endDate || prev.draft.endDate < iso ? iso : prev.draft.endDate,
                },
              }))
            }
          />
          <BsDateInput
            label={tx("अन्त्य मिति (एक दिने भए समान राख्नुहोस्)", "End date (same for 1-day)")}
            value={eventModal.draft.endDate}
            onChange={(iso) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, endDate: iso } }))}
          />
        </div>
      )}

      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{tx("टिप्पणी (वैकल्पिक)", "Notes (optional)")}</span>
        <textarea
          rows={3}
          className="field"
          placeholder={tx("थप विवरण वा निर्देशन...", "Additional details or instructions...")}
          value={eventModal.draft.notes}
          onChange={(e) => setEventModal((prev) => ({ ...prev, draft: { ...prev.draft, notes: e.target.value } }))}
        />
      </label>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header & Top Action Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <CalendarRange className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("शैक्षिक कार्यतालिका", "Academic Calendar")}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {tx("विभाग र कक्षागत गतिविधिहरू तालिकामा हेर्नुहोस्, भित्तेपात्रो खोल्नुहोस् वा नयाँ कार्यक्रम थप्नुहोस्।", "Browse department & class events in a table, open the wall calendar, or add new calendar events.")}
          </p>
        </div>

        {header && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Side View Switcher: List | Wall Calendar | 1-Page Report */}
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  viewMode === "list"
                    ? "bg-brand text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <List className="h-4 w-4" aria-hidden="true" />
                {tx("लिस्ट", "List")}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  viewMode === "calendar"
                    ? "bg-brand text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                {tx("भित्तेपात्रो", "Calendar View")}
              </button>
              <button
                type="button"
                onClick={() => setViewMode("report")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  viewMode === "report"
                    ? "bg-brand text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                {tx("एक-पाना रिपोर्ट", "1-Page Report")}
              </button>
            </div>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={openSummaryModal}
                  className="btn-ghost h-9 gap-1.5 px-3 text-sm"
                >
                  <Settings2 className="h-4 w-4" aria-hidden="true" />
                  {tx("सारांश / स्थिति", "Summary")}
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="btn h-9 gap-1.5 px-3.5 text-sm font-semibold"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {tx("कार्यक्रम थप्नुहोस्", "Add Calendar Event")}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {!orgId && <p className="text-sm text-slate-500">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}

      {/* Department / Class / Academic Year Selector Bar */}
      {orgId && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm print:hidden dark:border-slate-800 dark:bg-slate-900">
          <label className="block min-w-[180px] flex-1 text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{tx("विभाग", "Department")}</span>
            <select className="field h-9" value={deptId} onChange={(e) => { setDeptId(e.target.value); setClassId(""); }}>
              {depts.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>)}
            </select>
          </label>
          <label className="block min-w-[180px] flex-1 text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{tx("कक्षा / कार्यक्रम", "Class / Program")}</span>
            <select className="field h-9" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">{tx("सबै कक्षा (विभाग स्तर)", "All classes (Department)")}</option>
              {deptClasses.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>)}
            </select>
          </label>
          <label className="block min-w-[160px] flex-1 text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">{tx("शैक्षिक वर्ष", "Academic Year")}</span>
            <select className="field h-9" value={yearId} onChange={(e) => setYearId(e.target.value)}>
              {years.map((y) => <option key={y.id} value={y.id}>{y.name}{y.is_active ? " ✓" : ""}</option>)}
            </select>
          </label>
        </div>
      )}

      {loading && <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>}

      {orgId && deptId && yearId && !header && !loading && (
        <div className="card space-y-3">
          <p className="text-sm">{tx("यो विभाग र वर्षको कार्यतालिका अझै बनेको छैन।", "No calendar exists for this department and year yet.")}</p>
          {canEdit ? (
            <button className="btn" disabled={busy} onClick={() => void createHeader()}>{tx("कार्यतालिका बनाउनुहोस्", "Create calendar")}</button>
          ) : (
            <p className="helper">{tx("विभाग प्रमुखले बनाएपछि देखिन्छ।", "It appears after the department head creates it.")}</p>
          )}
        </div>
      )}

      {header && (
        <>
          {/* Compact KPI / Summary Strip (Hidden on 1-Page Report print) */}
          {viewMode !== "report" && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 print:hidden">
              <div className="flex items-center gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                  <CalendarRange className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-extrabold leading-tight text-indigo-700 num dark:text-indigo-300">{visibleItems.length}</p>
                  <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-indigo-600/80 dark:text-indigo-400">{tx("कुल गतिविधि", "Total Events")}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-extrabold leading-tight text-emerald-700 num dark:text-emerald-300">{fixedCount}</p>
                  <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-emerald-600/80 dark:text-emerald-400">{tx("मिति तोकिएको", "Scheduled")}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3 dark:border-amber-900/50 dark:bg-amber-950/20">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-extrabold leading-tight text-amber-700 num dark:text-amber-300">{tbaCount}</p>
                  <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-amber-600/80 dark:text-amber-400">{tx("मिति नतोकिएको (TBA)", "Unscheduled (TBA)")}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-violet-200/80 bg-violet-50/40 p-3 dark:border-violet-900/50 dark:bg-violet-950/20">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold leading-tight text-violet-700 dark:text-violet-300">
                    {header.status === "published" ? tx("प्रकाशित", "Published") : tx("मस्यौदा", "Draft")}
                  </p>
                  <p className="truncate text-[11px] font-medium text-violet-600/80 num dark:text-violet-400">
                    {header.classStart ? displayDate(header.classStart, datePref) : tx("कक्षा सुरु मिति छैन", "No start date")}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* VIEW 1 (DEFAULT): Attractive Royal-Blue Table of Department Events */}
          {viewMode === "list" && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      type="text"
                      className="field h-8 w-56 pl-8 text-xs sm:w-64"
                      placeholder={tx("कार्यक्रम, प्रकार वा कक्षा खोज्नुहोस्...", "Search event, type, or class...")}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <select
                    className="field h-8 w-auto text-xs"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    <option value="">{tx("सबै प्रकार", "All types")}</option>
                    {itemTypes.map((t) => <option key={t.code} value={t.code}>{pick(t.ne, t.en)}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
                    {filteredTableItems.length} {tx("कार्यक्रम", "events")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setViewMode("calendar")}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                  >
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("भित्तेपात्रोमा हेर्नुहोस्", "Open Wall Calendar")}
                  </button>
                </div>
              </div>

              <div className="max-h-[560px] overflow-auto">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-blue-700 text-[11px] font-bold uppercase tracking-wider text-white dark:bg-blue-900">
                    <tr>
                      <th className="w-11 px-3.5 py-2.5">#</th>
                      <th className="px-3.5 py-2.5">{tx("मिति र बार (BS)", "Date & Day (BS)")}</th>
                      <th className="px-3.5 py-2.5">{tx("प्रकार", "Type")}</th>
                      <th className="px-3.5 py-2.5">{tx("कार्यक्रमको शीर्षक", "Event Title")}</th>
                      <th className="px-3.5 py-2.5">{tx("कक्षा", "Class")}</th>
                      <th className="px-3.5 py-2.5 text-center">{tx("होम पात्रो", "Home")}</th>
                      <th className="px-3.5 py-2.5 text-right">{tx("कार्य", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTableItems.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">
                          {visibleItems.length === 0
                            ? tx("अहिलेसम्म कुनै विभागीय कार्यक्रम थपिएको छैन। माथिको '+ कार्यक्रम थप्नुहोस्' बटन थिचेर थप्नुहोस्।", "No department calendar events yet. Click '+ Add Calendar Event' above to add one.")
                            : tx("खोजिएको विवरण अनुसार कुनै कार्यक्रम भेटिएन।", "No events match your search filter.")}
                        </td>
                      </tr>
                    ) : (
                      filteredTableItems.map((it, idx) => {
                        const badgeCls =
                          TYPE_BADGE[it.itemType] ??
                          "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800";
                        return (
                          <tr key={it.id} className="transition hover:bg-blue-50/40 dark:hover:bg-slate-800/50">
                            <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-500 num">{idx + 1}</td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              {it.isTba || !it.startDate ? (
                                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                                  TBA · {it.tbaText || tx("मिति नतोकिएको", "Unscheduled")}
                                </span>
                              ) : (
                                <div>
                                  <div className="font-semibold text-slate-900 num dark:text-slate-100">
                                    {displayDate(it.startDate, datePref)}
                                    {it.endDate && it.endDate !== it.startDate ? ` – ${displayDate(it.endDate, datePref)}` : ""}
                                  </div>
                                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                    {weekdayName(it.startDate)}
                                    {it.endDate && it.endDate !== it.startDate ? ` – ${weekdayName(it.endDate)}` : ""}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeCls}`}>
                                {typeLabel(it.itemType)}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 align-top">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {pick(it.title, it.titleEn || null)}
                              </div>
                              {it.title && it.titleEn && it.title !== it.titleEn && (
                                <div className="text-xs text-slate-500 dark:text-slate-400">{it.titleEn}</div>
                              )}
                              {it.notes && (
                                <div className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">{it.notes}</div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                              <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                {classLabelOf(it.classId)}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-center align-top whitespace-nowrap">
                              {!it.isTba && it.showOnHome ? (
                                <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  {tx("देखिन्छ", "Visible")}
                                </span>
                              ) : (
                                <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                                  {tx("लुकेको", "Hidden")}
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 text-right align-top whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => openViewModal(it)}
                                  title={tx("हेर्नुहोस्", "View")}
                                  className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                                >
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </button>
                                {canEdit && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(it)}
                                      title={tx("सम्पादन", "Edit")}
                                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800"
                                    >
                                      <Pencil className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void removeItem(it.id)}
                                      title={tx("मेटाउनुहोस्", "Delete")}
                                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/50"
                                    >
                                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW 2: Full Wall Calendar (गते र बार सहितको पूरा भित्तेपात्रो) */}
          {viewMode === "calendar" && (
            <div className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
                <div>
                  <h2 className="section-title flex items-center gap-2">
                    <CalendarDays className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    {tx("गते र बार सहितको पूरा भित्तेपात्रो", "Full Wall Calendar (BS Date & Weekday)")}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tx("यहाँ क्याम्पस वार्षिक पात्रोका बिदा/कार्यक्रम र यो विभागका कार्यक्रम दुबै गते, बार र तिथी सहित देखिन्छन्।", "Campus annual holidays/events and this department's events are shown together with BS dates, weekdays, and tithi.")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className="btn-ghost h-8 gap-1.5 px-3 text-xs"
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("तालिकामा फर्कनुहोस्", "Back to Table")}
                </button>
              </div>
              <CalendarGrid events={gridEvents} weeklyOff={weeklyOffDays} system={system} />
            </div>
          )}

          {/* VIEW 3: 1-Page Official Matrix Report */}
          {viewMode === "report" && (
            <AcademicCalendarMatrix
              storageKey={`acad_cal_matrix_${orgId}_${deptId}_${classId || "all"}_${yearId}`}
              classMirrorKey={classId ? `acad_cal_matrix_class_${classId}_${yearId}` : null}
              campusName={campusDisplayName}
              deptName={deptName ? pick(deptName.name, deptName.name_en) : ""}
              className={selClass ? pick(selClass.name, selClass.name_en) : ""}
              yearName={selYear?.name ?? ""}
              defaultStartDate={selYear?.start_date || header.classStart || todayIso()}
              defaultEndDate={selYear?.end_date || header.classEnd || todayIso()}
              weeklyOffDays={weeklyOffDays}
              holidayRanges={holidayRanges}
              items={matrixItems}
              canEdit={canEdit}
            />
          )}
        </>
      )}

      {/* Add / Edit / View Calendar Event Modal */}
      <RecordModal
        open={eventModal.open}
        title={
          eventModal.mode === "create"
            ? tx("नयाँ कार्यक्रम थप्नुहोस्", "Add Calendar Event")
            : eventModal.mode === "edit"
              ? tx("कार्यक्रम सम्पादन", "Edit Calendar Event")
              : tx("कार्यक्रमको विवरण", "Calendar Event Details")
        }
        breadcrumb={deptName ? `${pick(deptName.name, deptName.name_en)} · ${selYear?.name ?? ""}` : undefined}
        startInEdit={eventModal.mode !== "view"}
        dirty={isEventDirty}
        saving={busy}
        saveLabel={eventModal.mode === "edit" ? tx("अपडेट गर्नुहोस्", "Update") : tx("सेभ गर्नुहोस्", "Save")}
        cancelLabel={tx("रद्द गर्नुहोस्", "Cancel")}
        onClose={() => closeEventModal(false)}
        onCancel={() => closeEventModal(true)}
        onSave={
          eventModal.mode !== "view" && canEdit
            ? () => saveItemPayload(eventModal.draft, eventModal.editingId)
            : undefined
        }
        viewContent={
          viewingItem ? (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200">
                  {typeLabel(viewingItem.itemType)}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEditModal(viewingItem)}
                    className="btn-ghost h-8 gap-1.5 px-3 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    {tx("सम्पादन गर्नुहोस्", "Edit")}
                  </button>
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {pick(viewingItem.title, viewingItem.titleEn || null)}
              </h3>
              {viewingItem.title && viewingItem.titleEn && viewingItem.title !== viewingItem.titleEn && (
                <p className="text-xs text-slate-500">{viewingItem.titleEn}</p>
              )}
              <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/40">
                <div>
                  <span className="block text-[11px] font-semibold uppercase text-slate-500">{tx("मिति र बार", "Date & Day")}</span>
                  <span className="font-semibold text-slate-800 num dark:text-slate-200">
                    {viewingItem.isTba || !viewingItem.startDate
                      ? `TBA · ${viewingItem.tbaText || tx("मिति नतोकिएको", "Unscheduled")}`
                      : `${displayDate(viewingItem.startDate, datePref)} (${weekdayName(viewingItem.startDate)})${
                          viewingItem.endDate && viewingItem.endDate !== viewingItem.startDate
                            ? ` – ${displayDate(viewingItem.endDate, datePref)} (${weekdayName(viewingItem.endDate)})`
                            : ""
                        }`}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] font-semibold uppercase text-slate-500">{tx("कक्षा", "Class")}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{classLabelOf(viewingItem.classId)}</span>
                </div>
              </div>
              {viewingItem.notes && (
                <div>
                  <span className="block text-[11px] font-semibold uppercase text-slate-500">{tx("टिप्पणी", "Notes")}</span>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{viewingItem.notes}</p>
                </div>
              )}
            </div>
          ) : null
        }
        editContent={eventFormFields}
      />

      {/* Calendar Summary / Status Modal */}
      {summaryDraft && (
        <RecordModal
          open={summaryModalOpen}
          title={tx("कार्यतालिका सारांश र स्थिति", "Calendar Summary & Status")}
          breadcrumb={deptName ? pick(deptName.name, deptName.name_en) : undefined}
          startInEdit
          dirty={isSummaryDirty}
          saving={busy}
          saveLabel={tx("सारांश सेभ गर्नुहोस्", "Save Summary")}
          cancelLabel={tx("रद्द गर्नुहोस्", "Cancel")}
          onClose={() => setSummaryModalOpen(false)}
          onCancel={() => {
            setSummaryModalOpen(false);
            toast.info(tx("रद्द गरियो", "Cancelled"));
          }}
          onSave={canEdit ? () => saveSummaryDraft() : undefined}
          viewContent={null}
          editContent={
            <div className="grid gap-4 sm:grid-cols-2">
              <BsDateInput
                label={tx("कक्षा सुरु मिति (BS)", "Class start date (BS)")}
                value={summaryDraft.classStart}
                onChange={(iso) => canEdit && setSummaryDraft({ ...summaryDraft, classStart: iso })}
              />
              <BsDateInput
                label={tx("कक्षा अन्त्य मिति (BS)", "Class end date (BS)")}
                value={summaryDraft.classEnd}
                onChange={(iso) => canEdit && setSummaryDraft({ ...summaryDraft, classEnd: iso })}
              />
              <label className="block text-sm">
                <span className="mb-1 block font-medium">{tx("स्थिति", "Status")}</span>
                <select
                  className="field"
                  disabled={!canEdit}
                  value={summaryDraft.status}
                  onChange={(e) => setSummaryDraft({ ...summaryDraft, status: e.target.value as "draft" | "published" })}
                >
                  <option value="draft">{tx("मस्यौदा", "Draft")}</option>
                  <option value="published">{tx("प्रकाशित (शिक्षक र विद्यार्थीले देख्छन्)", "Published (visible to teachers & students)")}</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium">{tx("टिप्पणी", "Notes")}</span>
                <input
                  className="field"
                  disabled={!canEdit}
                  value={summaryDraft.notes}
                  onChange={(e) => setSummaryDraft({ ...summaryDraft, notes: e.target.value })}
                />
              </label>
            </div>
          }
        />
      )}

      {typesOpen && orgId && (
        <ItemTypesModal
          orgId={orgId}
          types={itemTypes}
          onClose={() => setTypesOpen(false)}
          onChange={setItemTypes}
        />
      )}
    </div>
  );
}
