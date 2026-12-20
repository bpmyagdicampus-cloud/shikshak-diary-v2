import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

export interface DeptOption {
  id: string;
  name: string;
  name_en: string | null;
}

export interface DailyRoutine {
  id: string;
  org_id: string;
  department_id: string | null;
  faculty_label: string;
  program_name: string;
  academic_year_label: string;
  title: string;
  effective_from: string;
  note: string;
  sig_left_name: string;
  sig_left_title: string;
  sig_mid_name: string;
  sig_mid_title: string;
  sig_right_name: string;
  sig_right_title: string;
  is_active: boolean;
  created_at: string;
}

export interface RoutineSlot {
  id: string;
  routine_id: string;
  slot_order: number;
  label: string;
  time_range: string;
  is_break: boolean;
}

export interface RoutineRow {
  id: string;
  routine_id: string;
  row_order: number;
  year_label: string;
  group_label: string;
  effective_from: string;
}

export interface RoutineEntry {
  id: string;
  routine_id: string;
  row_id: string;
  slot_id: string;
  subject_name: string;
  code_no: string;
  room_no: string;
  teacher_name: string;
}

export interface RoutineDraft {
  id?: string;
  department_id: string | null;
  faculty_label: string;
  program_name: string;
  academic_year_label: string;
  title: string;
  effective_from: string;
  note: string;
  sig_left_name: string;
  sig_left_title: string;
  sig_mid_name: string;
  sig_mid_title: string;
  sig_right_name: string;
  sig_right_title: string;
}

export const DEFAULT_ROUTINE_NOTE =
  "Time schedule and subjects allotment to teachers may be changed as per need of campus. All the teachers are requested to submit their annual work plan within a week after the classes start. Taking attendance of the students of each class.";

export function useDailyRoutines() {
  const orgId = useAuthStore((s) => s.currentCampusId);

  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [routines, setRoutines] = useState<DailyRoutine[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [slots, setSlots] = useState<RoutineSlot[]>([]);
  const [rows, setRows] = useState<RoutineRow[]>([]);
  const [entries, setEntries] = useState<RoutineEntry[]>([]);
  const [subjectSuggestions, setSubjectSuggestions] = useState<string[]>([]);
  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    if (!orgId) {
      setRoutines([]);
      setDepartments([]);
      setSelectedId("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [deptRes, rRes, subRes] = await Promise.all([
        supabase
          .from("departments")
          .select("id,name,name_en")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("daily_routines")
          .select("*")
          .eq("org_id", orgId)
          .order("created_at", { ascending: false }),
        supabase
          .from("subjects")
          .select("name")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
      ]);

      setDepartments(asRows<DeptOption>(deptRes.data));
      setSubjectSuggestions(asRows<{ name: string }>(subRes.data).map((s) => s.name));

      if (rRes.error) {
        if (/relation .* does not exist/i.test(rRes.error.message)) {
          setTableReady(false);
          setRoutines([]);
          setSelectedId("");
        } else {
          setError(rRes.error.message);
        }
      } else {
        setTableReady(true);
        const list = asRows<DailyRoutine>(rRes.data);
        setRoutines(list);
        setSelectedId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? ""));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  const loadDetail = useCallback(async (routineId: string) => {
    if (!routineId || !tableReady) {
      setSlots([]);
      setRows([]);
      setEntries([]);
      return;
    }
    const [sRes, rowRes, eRes] = await Promise.all([
      supabase
        .from("daily_routine_slots")
        .select("*")
        .eq("routine_id", routineId)
        .order("slot_order", { ascending: true }),
      supabase
        .from("daily_routine_rows")
        .select("*")
        .eq("routine_id", routineId)
        .order("row_order", { ascending: true }),
      supabase
        .from("daily_routine_entries")
        .select("*")
        .eq("routine_id", routineId),
    ]);
    if (!sRes.error) setSlots(asRows<RoutineSlot>(sRes.data));
    if (!rowRes.error) setRows(asRows<RoutineRow>(rowRes.data));
    if (!eRes.error) setEntries(asRows<RoutineEntry>(eRes.data));
  }, [tableReady]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const saveRoutine = async (d: RoutineDraft): Promise<{ id?: string; error: string | null }> => {
    if (!orgId) return { error: "No campus selected" };
    const payload = {
      org_id: orgId,
      department_id: d.department_id || null,
      faculty_label: d.faculty_label.trim(),
      program_name: d.program_name.trim(),
      academic_year_label: d.academic_year_label.trim(),
      title: d.title.trim(),
      effective_from: d.effective_from.trim(),
      note: d.note.trim(),
      sig_left_name: d.sig_left_name.trim(),
      sig_left_title: d.sig_left_title.trim(),
      sig_mid_name: d.sig_mid_name.trim(),
      sig_mid_title: d.sig_mid_title.trim(),
      sig_right_name: d.sig_right_name.trim(),
      sig_right_title: d.sig_right_title.trim(),
      updated_at: new Date().toISOString(),
    };
    if (d.id) {
      const { error: err } = await supabase.from("daily_routines").update(payload).eq("id", d.id);
      if (err) return { error: err.message };
      await loadList();
      return { id: d.id, error: null };
    }
    const { data, error: err } = await supabase.from("daily_routines").insert(payload).select("id").single();
    if (err) return { error: err.message };
    const newId = (data as { id: string }).id;
    // Seed a sensible default schedule matching typical morning campus layout
    await supabase.from("daily_routine_slots").insert([
      { routine_id: newId, slot_order: 1, label: "P1", time_range: "5:45-6:30AM", is_break: false },
      { routine_id: newId, slot_order: 2, label: "P2", time_range: "6:30-7:15AM", is_break: false },
      { routine_id: newId, slot_order: 3, label: "Break", time_range: "7:15-7:35AM", is_break: true },
      { routine_id: newId, slot_order: 4, label: "P3", time_range: "7:35-8:20AM", is_break: false },
      { routine_id: newId, slot_order: 5, label: "P4", time_range: "8:20-9:05AM", is_break: false },
      { routine_id: newId, slot_order: 6, label: "P5", time_range: "9:05-9:50AM", is_break: false },
    ]);
    await loadList();
    setSelectedId(newId);
    return { id: newId, error: null };
  };

  const deleteRoutine = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routines").delete().eq("id", id);
    if (err) return err.message;
    await loadList();
    return null;
  };

  const addSlot = async (timeRange: string, label: string, isBreak: boolean): Promise<string | null> => {
    if (!selectedId) return "Select a routine first";
    const maxOrder = slots.reduce((m, s) => Math.max(m, s.slot_order), 0);
    const { error: err } = await supabase.from("daily_routine_slots").insert({
      routine_id: selectedId,
      slot_order: maxOrder + 1,
      label: label.trim() || (isBreak ? "Break" : `P${maxOrder + 1}`),
      time_range: timeRange.trim(),
      is_break: isBreak,
    });
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  const updateSlot = async (id: string, patch: Partial<Pick<RoutineSlot, "label" | "time_range" | "is_break" | "slot_order">>): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routine_slots").update(patch).eq("id", id);
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  const deleteSlot = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routine_slots").delete().eq("id", id);
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  const addRow = async (yearLabel: string, groupLabel: string, effectiveFrom: string): Promise<string | null> => {
    if (!selectedId) return "Select a routine first";
    const maxOrder = rows.reduce((m, r) => Math.max(m, r.row_order), 0);
    const { error: err } = await supabase.from("daily_routine_rows").insert({
      routine_id: selectedId,
      row_order: maxOrder + 1,
      year_label: yearLabel.trim(),
      group_label: groupLabel.trim(),
      effective_from: effectiveFrom.trim(),
    });
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  const updateRow = async (id: string, patch: Partial<Pick<RoutineRow, "year_label" | "group_label" | "effective_from" | "row_order">>): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routine_rows").update(patch).eq("id", id);
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  const deleteRow = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routine_rows").delete().eq("id", id);
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  const saveEntry = async (
    rowId: string,
    slotId: string,
    subjectName: string,
    codeNo: string,
    roomNo: string,
    teacherName: string,
  ): Promise<string | null> => {
    if (!selectedId) return "Select a routine first";
    const existing = entries.find((e) => e.row_id === rowId && e.slot_id === slotId);
    const payload = {
      routine_id: selectedId,
      row_id: rowId,
      slot_id: slotId,
      subject_name: subjectName.trim(),
      code_no: codeNo.trim(),
      room_no: roomNo.trim(),
      teacher_name: teacherName.trim(),
    };
    const { error: err } = existing
      ? await supabase.from("daily_routine_entries").update(payload).eq("id", existing.id)
      : await supabase.from("daily_routine_entries").insert(payload);
    if (err) return err.message;
    await loadDetail(selectedId);
    return null;
  };

  return {
    departments,
    routines,
    selectedId,
    setSelectedId,
    slots,
    rows,
    entries,
    subjectSuggestions,
    tableReady,
    loading,
    error,
    reload: loadList,
    saveRoutine,
    deleteRoutine,
    addSlot,
    updateSlot,
    deleteSlot,
    addRow,
    updateRow,
    deleteRow,
    saveEntry,
  };
}
