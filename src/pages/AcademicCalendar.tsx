import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import BsDateInput from "../components/common/BsDateInput";
import EntryRow, { InlineEdit } from "../components/EntryRow";
import CalendarGrid from "../components/calendar/CalendarGrid";
import AcademicCalendarMatrix, { type HolidayRange, type MatrixCalendarItem } from "../components/calendar/AcademicCalendarMatrix";
import type { CalEvent } from "../lib/calendarDays";
import type { ItemAction } from "../components/ItemMenu";
import ItemTypesModal, { DEFAULT_DEPT_ITEM_TYPES, type DeptItemType } from "../components/calendar/ItemTypesModal";

/** विभाग अनुसार शैक्षिक कार्यतालिका — एउटै डेटा स्रोत: फाराम → पात्रो / Upcoming / Unit Plan / एक-पाना रिपोर्ट */
type ItemType = string;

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
  id: string; class_start: string | null; class_end: string | null;
  total_working_days: number | null; total_teaching_days: number | null;
  status: "draft" | "published"; notes: string;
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
  const [newItem, setNewItem] = useState<ItemDraft>(() => emptyItem(""));
  const [editItemId, setEditItemId] = useState<string | null>(null);
  const [editItem, setEditItem] = useState<ItemDraft>(() => emptyItem(""));
  const [viewId, setViewId] = useState<string | null>(null);
  const [tab, setTab] = useState<"events" | "report">("events");
  const [itemTypes, setItemTypes] = useState<DeptItemType[]>(DEFAULT_DEPT_ITEM_TYPES);
  const [typesOpen, setTypesOpen] = useState(false);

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

  useEffect(() => {
    setNewItem((cur) => ({ ...cur, classId }));
  }, [classId]);

  // Load classes + campus annual calendar events (auto-merged!) + weekly off days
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

  const saveHeader = async () => {
    if (!header) return;
    if (header.classStart && header.classEnd && header.classEnd < header.classStart) {
      return toast.error(tx("कक्षा अन्त्य सुरुभन्दा पछि हुनुपर्छ।", "Class end must be after class start."));
    }
    setBusy(true);
    const ok = await writeOp(
      () =>
        supabase
          .from("academic_calendars")
          .update({
            class_start: header.classStart || null,
            class_end: header.classEnd || null,
            total_working_days: header.totalWorkingDays,
            total_teaching_days: header.totalTeachingDays,
            status: header.status,
            notes: header.notes,
          })
          .eq("id", header.id),
      tx("सेभ भयो", "Saved")
    );
    setBusy(false);
    if (ok) {
      notifyHome();
      await load();
    }
  };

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
    }, existingId ? tx("अपडेट भयो", "Updated") : tx("थपियो", "Added"));
    setBusy(false);
    if (ok) {
      notifyHome();
      await load();
    }
    return ok;
  };

  const addItem = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await saveItemPayload(newItem, null);
    if (ok) setNewItem(emptyItem(classId));
  };

  const saveEditItem = async () => {
    if (!editItemId) return;
    const ok = await saveItemPayload(editItem, editItemId);
    if (ok) setEditItemId(null);
  };

  const removeItem = async (id: string) => {
    if (!confirm(tx("यो प्रविष्टि मेटाउने?", "Delete this entry?"))) return;
    setBusy(true);
    await writeOp(() => supabase.from("academic_calendar_items").delete().eq("id", id), tx("मेटियो", "Deleted"));
    setBusy(false);
    notifyHome();
    await load();
  };

  const itemActions = (it: Item): ItemAction[] => {
    const base: ItemAction[] = [{ label: tx("हेर्नुहोस्", "View"), onClick: () => setViewId(viewId === it.id ? null : it.id) }];
    if (!canEdit) return base;
    return [
      ...base,
      {
        label: tx("सम्पादन", "Edit"),
        onClick: () => {
          setEditItemId(it.id);
          setEditItem({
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
        },
      },
      { label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void removeItem(it.id) },
    ];
  };

  const deptClasses = useMemo(() => classes.filter((c) => !c.department_id || c.department_id === deptId), [classes, deptId]);
  const selClass = deptClasses.find((c) => c.id === classId);
  const deptName = depts.find((d) => d.id === deptId);
  const selYear = years.find((y) => y.id === yearId);
  const activeOrg = orgOptions.find((o) => o.id === orgId);
  const campusDisplayName = activeOrg ? (activeOrg.name_en || activeOrg.name) : "";
  const system: "bs" | "ad" = selYear?.calendar_system === "ad" ? "ad" : "bs";

  const classLabelOf = (cid: string | null) => {
    if (!cid) return tx("सबै कक्षा", "All classes");
    const c = classes.find((x) => x.id === cid);
    return c ? pick(c.name, c.name_en) : tx("कक्षा", "Class");
  };

  const holidayRanges: HolidayRange[] = useMemo(
    () => campusRaw.filter((e) => e.teaching_off).map((e) => ({ start: e.start_date, end: e.end_date || e.start_date, title: e.title })),
    [campusRaw]
  );

  // Filter department items for the selected class (null classId = applies to ALL classes)
  const visibleItems = useMemo(
    () => items.filter((it) => !classId || !it.classId || it.classId === classId),
    [items, classId]
  );

  // Merge Campus Annual Calendar events + Department/Class items for Matrix Report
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

  // Merge Campus + fixed-date Dept items for CalendarGrid view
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

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="page-title">{tx("शैक्षिक कार्यतालिका", "Academic calendar")}</h1>
        <p className="text-sm text-slate-500">
          {tx("फारामबाट विभाग र कक्षाअनुसार कार्यक्रम इन्ट्री गर्नुहोस् — ती क्याम्पस पात्रो, आगामी कार्यक्रम र एक-पाना रिपोर्टमा स्वतः देखिन्छन्।", "Enter department & class events via form — they auto-sync to the calendar, Upcoming Events, and the 1-page official report.")}
        </p>
      </div>

      {!orgId && <p className="text-sm text-slate-500">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>}

      {orgId && (
        <div className="flex flex-wrap gap-3 print:hidden">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("विभाग", "Department")}</span>
            <select className="field max-w-xs" value={deptId} onChange={(e) => { setDeptId(e.target.value); setClassId(""); }}>
              {depts.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("कक्षा / कार्यक्रम", "Class / Program")}</span>
            <select className="field max-w-xs" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">{tx("सबै कक्षा (विभाग स्तर)", "All classes (Department)")}</option>
              {deptClasses.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>)}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("शैक्षिक वर्ष", "Academic year")}</span>
            <select className="field max-w-xs" value={yearId} onChange={(e) => setYearId(e.target.value)}>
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
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-sm print:hidden dark:border-slate-700 dark:bg-slate-900">
            <button type="button" onClick={() => setTab("events")} className={`rounded-md px-3.5 py-1.5 font-medium transition ${tab === "events" ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
              {tx("कार्यक्रम फाराम र पात्रो", "Events Form & Calendar")}
            </button>
            <button type="button" onClick={() => setTab("report")} className={`rounded-md px-3.5 py-1.5 font-medium transition ${tab === "report" ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
              {tx("कक्षागत रिपोर्ट (एक पाना)", "Class Report (1-Page Matrix)")}
            </button>
          </div>

          {tab === "report" && (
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

          {tab === "events" && (
            <>
              <div className="card grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 flex flex-wrap items-center gap-2 font-semibold">
                  <span>{deptName ? pick(deptName.name, deptName.name_en) : ""} · {tx("सारांश", "Summary")}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-normal dark:bg-slate-800">
                    {header.status === "published" ? tx("प्रकाशित", "Published") : tx("मस्यौदा", "Draft")}
                  </span>
                </div>
                <BsDateInput label={tx("कक्षा सुरु मिति", "Class start date")} value={header.classStart} onChange={(iso) => canEdit && setHeader({ ...header, classStart: iso })} />
                <BsDateInput label={tx("कक्षा अन्त्य मिति", "Class end date")} value={header.classEnd} onChange={(iso) => canEdit && setHeader({ ...header, classEnd: iso })} />
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("स्थिति", "Status")}</span>
                  <select className="field" disabled={!canEdit} value={header.status} onChange={(e) => setHeader({ ...header, status: e.target.value as "draft" | "published" })}>
                    <option value="draft">{tx("मस्यौदा", "Draft")}</option>
                    <option value="published">{tx("प्रकाशित (शिक्षकले देख्छन्)", "Published (visible to teachers)")}</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("टिप्पणी", "Notes")}</span>
                  <input className="field" disabled={!canEdit} value={header.notes} onChange={(e) => setHeader({ ...header, notes: e.target.value })} />
                </label>
                {canEdit && (
                  <div className="sm:col-span-2">
                    <button className="btn" disabled={busy} onClick={() => void saveHeader()}>{tx("सारांश सेभ गर्नुहोस्", "Save summary")}</button>
                  </div>
                )}
              </div>

              {/* Unified Event Entry Form (Fixed Date or TBA) */}
              {canEdit && (
                <form onSubmit={addItem} className="card space-y-4">
                  <h2 className="section-title">{tx("नयाँ कार्यक्रम थप्नुहोस्", "Add Calendar Event")}</h2>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm">
                      <span className="mb-1 flex items-center justify-between gap-2 font-medium">
                        <span>{tx("कार्यक्रमको प्रकार", "Item type")}</span>
                        <button type="button" onClick={() => setTypesOpen(true)} className="text-xs font-semibold text-brand hover:underline">
                          {tx("प्रकार थप्नुहोस् / सच्याउनुहोस्", "Manage types")}
                        </button>
                      </span>
                      <select
                        className="field"
                        value={newItem.itemType}
                        onChange={(e) => {
                          const code = e.target.value;
                          const info = itemTypes.find((x) => x.code === code);
                          setNewItem({
                            ...newItem,
                            itemType: code,
                            title: newItem.title || (info?.ne ?? ""),
                            titleEn: newItem.titleEn || (info?.en ?? ""),
                          });
                        }}
                      >
                        {itemTypes.map((t) => <option key={t.code} value={t.code}>{pick(t.ne, t.en)}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium">{tx("कक्षा (ऐच्छिक)", "Class (optional)")}</span>
                      <select className="field" value={newItem.classId} onChange={(e) => setNewItem({ ...newItem, classId: e.target.value })}>
                        <option value="">{tx("सबै कक्षा", "All classes")}</option>
                        {deptClasses.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium">{tx("शीर्षक (नेपाली) *", "Title (Nepali) *")}</span>
                      <input className="field" placeholder={tx("जस्तै: प्रथम त्रैमासिक परीक्षा", "e.g. प्रथम त्रैमासिक परीक्षा")} value={newItem.title} onChange={(e) => setNewItem({ ...newItem, title: e.target.value })} />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium">{tx("शीर्षक (अंग्रेजी)", "Title (English)")}</span>
                      <input className="field" placeholder={tx("जस्तै: First-Term Examination", "e.g. First-Term Examination")} value={newItem.titleEn} onChange={(e) => setNewItem({ ...newItem, titleEn: e.target.value })} />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                      <input type="checkbox" className="h-4 w-4" checked={newItem.isTba} onChange={(e) => setNewItem({ ...newItem, isTba: e.target.checked })} />
                      {tx("मिति फिक्स नभएको (TBA)", "Date not fixed yet (TBA)")}
                    </label>
                    {!newItem.isTba && (
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                        <input type="checkbox" className="h-4 w-4" checked={newItem.showOnHome} onChange={(e) => setNewItem({ ...newItem, showOnHome: e.target.checked })} />
                        {tx("होम क्यालेन्डर र आगामी कार्यक्रममा देखाउनुहोस्", "Show on Home calendar & Upcoming")}
                      </label>
                    )}
                  </div>

                  {newItem.isTba ? (
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium">{tx("रिपोर्टमा देखिने सूचना (TBA)", "Notice text for report (TBA)")}</span>
                      <input className="field" placeholder={tx("जस्तै: As per TU Notice / त्रि.वि. सूचना अनुसार", "e.g. As per TU Notice")} value={newItem.tbaText} onChange={(e) => setNewItem({ ...newItem, tbaText: e.target.value })} />
                    </label>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <BsDateInput label={tx("सुरु मिति *", "Start date *")} value={newItem.startDate} onChange={(iso) => setNewItem({ ...newItem, startDate: iso, endDate: !newItem.endDate || newItem.endDate < iso ? iso : newItem.endDate })} />
                      <BsDateInput label={tx("अन्त्य मिति (एक दिने भए समान राख्नुहोस्)", "End date (same for 1-day)")} value={newItem.endDate} onChange={(iso) => setNewItem({ ...newItem, endDate: iso })} />
                    </div>
                  )}

                  <input className="field" placeholder={tx("टिप्पणी (वैकल्पिक)", "Notes (optional)")} value={newItem.notes} onChange={(e) => setNewItem({ ...newItem, notes: e.target.value })} />
                  <div>
                    <button className="btn" disabled={busy}>{tx("थप्नुहोस्", "Add")}</button>
                  </div>
                </form>
              )}

              {/* Combined Campus + Department Calendar Grid */}
              <div className="card">
                <p className="mb-2 text-xs text-slate-500">
                  {tx("यहाँ क्याम्पस वार्षिक पात्रोका बिदा/कार्यक्रम र विभागीय कार्यक्रम दुबै एकैसाथ देखिन्छन्।", "Campus annual calendar holidays/events and department events are merged here automatically.")}
                </p>
                <CalendarGrid events={gridEvents} weeklyOff={weeklyOffDays} system={system} />
              </div>

              {/* Department/Class Entries List */}
              <div className="space-y-2.5">
                <h2 className="section-title">{tx("विभाग र कक्षागत प्रविष्टिहरू", "Department & Class Entries")} ({visibleItems.length})</h2>
                {visibleItems.map((it) => (
                  <EntryRow key={it.id} title={`${typeLabel(it.itemType)} · ${pick(it.title, it.titleEn || null)}`} archived={false} actions={itemActions(it)}>
                    <div className="flex flex-wrap items-center gap-2 helper">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {classLabelOf(it.classId)}
                      </span>
                      {it.isTba ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                          TBA · {it.tbaText || tx("मिति फिक्स नभएको", "Unscheduled")}
                        </span>
                      ) : it.startDate ? (
                        <span className="num">
                          {displayDate(it.startDate, datePref)}
                          {it.endDate && it.endDate !== it.startDate ? ` – ${displayDate(it.endDate, datePref)}` : ""}
                        </span>
                      ) : null}
                      {it.notes ? ` · ${it.notes}` : ""}
                    </div>
                    {editItemId === it.id && (
                      <InlineEdit onSave={() => void saveEditItem()} onCancel={() => setEditItemId(null)} busy={busy}>
                        <select className="field" value={editItem.itemType} onChange={(e) => setEditItem({ ...editItem, itemType: e.target.value as ItemType })}>
                          {itemTypes.map((t) => <option key={t.code} value={t.code}>{pick(t.ne, t.en)}</option>)}
                        </select>
                        <select className="field" value={editItem.classId} onChange={(e) => setEditItem({ ...editItem, classId: e.target.value })}>
                          <option value="">{tx("सबै कक्षा", "All classes")}</option>
                          {deptClasses.map((c) => <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>)}
                        </select>
                        <input className="field" placeholder={tx("शीर्षक (नेपाली)", "Title (Nepali)")} value={editItem.title} onChange={(e) => setEditItem({ ...editItem, title: e.target.value })} />
                        <input className="field" placeholder={tx("शीर्षक (अंग्रेजी)", "Title (English)")} value={editItem.titleEn} onChange={(e) => setEditItem({ ...editItem, titleEn: e.target.value })} />
                        <label className="flex items-center gap-2 text-xs font-medium sm:col-span-2">
                          <input type="checkbox" checked={editItem.isTba} onChange={(e) => setEditItem({ ...editItem, isTba: e.target.checked })} />
                          {tx("मिति फिक्स नभएको (TBA)", "Unscheduled (TBA)")}
                        </label>
                        {editItem.isTba ? (
                          <input className="field sm:col-span-2" placeholder={tx("सूचना पाठ (TBA)", "TBA notice text")} value={editItem.tbaText} onChange={(e) => setEditItem({ ...editItem, tbaText: e.target.value })} />
                        ) : (
                          <>
                            <BsDateInput label={tx("सुरु", "From")} value={editItem.startDate} onChange={(iso) => setEditItem({ ...editItem, startDate: iso })} />
                            <BsDateInput label={tx("अन्त्य", "To")} value={editItem.endDate} onChange={(iso) => setEditItem({ ...editItem, endDate: iso })} />
                          </>
                        )}
                      </InlineEdit>
                    )}
                  </EntryRow>
                ))}
                {visibleItems.length === 0 && <p className="text-sm text-slate-500">{tx("कुनै प्रविष्टि छैन।", "No entries yet.")}</p>}
              </div>
            </>
          )}
        </>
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
