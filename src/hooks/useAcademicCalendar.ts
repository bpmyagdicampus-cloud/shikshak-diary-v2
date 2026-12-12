import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { asRows } from "../lib/crud";

/** Class-subject को विभाग र सक्रिय वर्षको प्रकाशित शैक्षिक कार्यतालिका */
export interface CalItem { id: string; item_type: string; title: string; start_date: string; end_date: string; notes: string }

export function useAcademicCalendar(csId: string | null): { items: CalItem[]; state: "idle" | "loading" | "none" | "ready" } {
  const [items, setItems] = useState<CalItem[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "none" | "ready">("idle");

  useEffect(() => {
    if (!csId) return;
    let cancelled = false;
    (async () => {
      setState("loading");
      const cs = await supabase.from("class_subjects").select("class_id").eq("id", csId).maybeSingle();
      const classId = (cs.data as { class_id: string } | null)?.class_id;
      const cl = classId ? await supabase.from("classes").select("department_id,academic_year_id").eq("id", classId).maybeSingle() : null;
      const c = (cl?.data ?? null) as { department_id: string; academic_year_id: string } | null;
      if (!c) return !cancelled && setState("none");
      const cal = await supabase.from("academic_calendars").select("id").eq("department_id", c.department_id).eq("academic_year_id", c.academic_year_id).eq("status", "published").maybeSingle();
      const calId = (cal.data as { id: string } | null)?.id;
      if (!calId) return !cancelled && setState("none");
      const it = await supabase.from("academic_calendar_items").select("id,item_type,title,start_date,end_date,notes").eq("calendar_id", calId).order("start_date");
      if (cancelled) return;
      setItems(asRows<CalItem>(it.data));
      setState("ready");
    })();
    return () => { cancelled = true; };
  }, [csId]);

  return { items, state };
}
