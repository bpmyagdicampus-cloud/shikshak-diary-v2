import { useEffect, useState } from "react";
import { Clock, NotebookPen } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { useT } from "../../lib/i18n";
import { asRows } from "../../lib/crud";
import { entryMatchesDay } from "../../lib/routineDays";

interface RoutineSlotItem {
  id: string;
  timeRange: string;
  program: string;
  yearLabel: string;
  groupLabel: string;
  subjectName: string;
  roomNo: string;
  classSubjectId: string | null;
  slotOrder: number;
}

interface Props {
  onQuickLog: (classSubjectId: string) => void;
}

export default function TeacherRoutineStrip({ onQuickLog }: Props) {
  const { tx } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [items, setItems] = useState<RoutineSlotItem[]>([]);

  useEffect(() => {
    if (!orgId || !userId) {
      setItems([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const rtRes = await supabase
        .from("daily_routines")
        .select("id,program_name")
        .eq("org_id", orgId)
        .eq("is_active", true);
      if (rtRes.error || !rtRes.data?.length) {
        if (!cancelled) setItems([]);
        return;
      }
      const routines = asRows<{ id: string; program_name: string }>(rtRes.data);
      const rIds = routines.map((r) => r.id);
      const rMap = new Map(routines.map((r) => [r.id, r.program_name]));

      let eRes = await supabase
        .from("daily_routine_entries")
        .select("id,routine_id,row_id,slot_id,class_subject_id,subject_name,room_no,days_of_week")
        .in("routine_id", rIds)
        .eq("teacher_user_id", userId);
      if (eRes.error) {
        const fb = await supabase
          .from("daily_routine_entries")
          .select("id,routine_id,row_id,slot_id,class_subject_id,subject_name,room_no")
          .in("routine_id", rIds)
          .eq("teacher_user_id", userId);
        eRes = fb as typeof eRes;
      }
      if (eRes.error || !eRes.data?.length) {
        if (!cancelled) setItems([]);
        return;
      }
      const todayDow = new Date().getDay();
      const entries = asRows<{
        id: string;
        routine_id: string;
        row_id: string;
        slot_id: string;
        class_subject_id: string | null;
        subject_name: string;
        room_no: string;
        days_of_week?: number[] | null;
      }>(eRes.data).filter((e) => entryMatchesDay(e.days_of_week, todayDow));
      if (!entries.length) {
        if (!cancelled) setItems([]);
        return;
      }

      const [sRes, rowRes] = await Promise.all([
        supabase.from("daily_routine_slots").select("id,time_range,slot_order").in("id", Array.from(new Set(entries.map((e) => e.slot_id)))),
        supabase.from("daily_routine_rows").select("id,year_label,group_label").in("id", Array.from(new Set(entries.map((e) => e.row_id)))),
      ]);
      const sMap = new Map(asRows<{ id: string; time_range: string; slot_order: number }>(sRes.data).map((s) => [s.id, s]));
      const rowMap = new Map(asRows<{ id: string; year_label: string; group_label: string }>(rowRes.data).map((r) => [r.id, r]));

      const list: RoutineSlotItem[] = entries
        .map((e) => {
          const sl = sMap.get(e.slot_id);
          const rw = rowMap.get(e.row_id);
          return {
            id: e.id,
            timeRange: sl?.time_range ?? "—",
            slotOrder: sl?.slot_order ?? 99,
            program: rMap.get(e.routine_id) ?? "",
            yearLabel: rw?.year_label ?? "",
            groupLabel: rw?.group_label ?? "",
            subjectName: e.subject_name,
            roomNo: e.room_no,
            classSubjectId: e.class_subject_id,
          };
        })
        .sort((a, b) => a.slotOrder - b.slotOrder);

      if (!cancelled) setItems(list);
    })();
    return () => { cancelled = true; };
  }, [orgId, userId]);

  if (!items.length) return null;

  return (
    <div className="card space-y-2.5 border-indigo-200/80 bg-indigo-50/30 dark:border-indigo-900 dark:bg-indigo-950/20">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-200">
          <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          {tx("आजको मेरो कक्षा तालिका (रूटिनबाट — क्लिक गरी सीधै डायरी भर्नुहोस्)", "My Daily Routine (click a period to log diary)")}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={!item.classSubjectId}
            onClick={() => item.classSubjectId && onQuickLog(item.classSubjectId)}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-left text-xs shadow-sm transition-all hover:border-indigo-400 hover:bg-indigo-50 disabled:cursor-default disabled:opacity-75 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
          >
            <div>
              <div className="font-bold text-indigo-700 dark:text-indigo-300">{item.timeRange}</div>
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {item.subjectName} · {item.program} {item.yearLabel}{item.groupLabel ? ` (${item.groupLabel})` : ""}
              </div>
              {item.roomNo && <div className="text-[10px] text-slate-500">{tx(`कोठा ${item.roomNo}`, `Room ${item.roomNo}`)}</div>}
            </div>
            {item.classSubjectId && <NotebookPen className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
  );
}
