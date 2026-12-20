import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { asRows } from "../lib/crud";

/** Class-subject को विभाग र सक्रिय वर्षको प्रकाशित शैक्षिक कार्यतालिका (त्यही कक्षा + साझा गतिविधि + class_start) */
export interface CalItem {
  id: string;
  item_type: string;
  title: string;
  title_en?: string | null;
  class_id?: string | null;
  start_date: string | null;
  end_date: string | null;
  is_tba?: boolean | null;
  tba_text?: string | null;
  notes: string;
}

export function useAcademicCalendar(csId: string | null): {
  items: CalItem[];
  classId: string | null;
  classStart: string | null;
  weeklyOff: number[];
  state: "idle" | "loading" | "none" | "ready";
} {
  const [items, setItems] = useState<CalItem[]>([]);
  const [classId, setClassId] = useState<string | null>(null);
  const [classStart, setClassStart] = useState<string | null>(null);
  const [weeklyOff, setWeeklyOff] = useState<number[]>([6]);
  const [state, setState] = useState<"idle" | "loading" | "none" | "ready">("idle");

  useEffect(() => {
    if (!csId) {
      setItems([]);
      setClassId(null);
      setClassStart(null);
      setState("idle");
      return;
    }
    let cancelled = false;
    (async () => {
      setState("loading");
      const cs = await supabase.from("class_subjects").select("class_id,org_id").eq("id", csId).maybeSingle();
      const csRow = cs.data as { class_id: string; org_id: string } | null;
      const cid = csRow?.class_id ?? null;
      if (!cancelled) setClassId(cid);

      if (csRow?.org_id) {
        const orgRes = await supabase.from("organizations").select("weekly_off_days").eq("id", csRow.org_id).maybeSingle();
        const w = (orgRes.data as { weekly_off_days?: number[] | null } | null)?.weekly_off_days;
        if (!cancelled && Array.isArray(w) && w.length > 0) setWeeklyOff(w);
      }

      const cl = cid ? await supabase.from("classes").select("department_id,academic_year_id").eq("id", cid).maybeSingle() : null;
      const c = (cl?.data ?? null) as { department_id: string; academic_year_id: string } | null;
      if (!c) {
        if (!cancelled) {
          setItems([]);
          setClassStart(null);
          setState("none");
        }
        return;
      }

      const cal = await supabase
        .from("academic_calendars")
        .select("id,class_start")
        .eq("department_id", c.department_id)
        .eq("academic_year_id", c.academic_year_id)
        .eq("status", "published")
        .maybeSingle();
      const calRow = cal.data as { id: string; class_start?: string | null } | null;
      const calId = calRow?.id;
      if (!calId) {
        if (!cancelled) {
          setItems([]);
          setClassStart(null);
          setState("none");
        }
        return;
      }

      let rawItems: CalItem[] = [];
      const it = await supabase
        .from("academic_calendar_items")
        .select("id,item_type,title,title_en,class_id,start_date,end_date,is_tba,tba_text,notes")
        .eq("calendar_id", calId)
        .order("start_date");
      if (it.error && /title_en|class_id|is_tba|tba_text/i.test(it.error.message)) {
        const fb = await supabase
          .from("academic_calendar_items")
          .select("id,item_type,title,start_date,end_date,notes")
          .eq("calendar_id", calId)
          .order("start_date");
        rawItems = asRows<CalItem>(fb.data);
      } else {
        rawItems = asRows<CalItem>(it.data);
      }

      if (cancelled) return;
      const relevant = rawItems.filter((item) => !item.class_id || item.class_id === cid);
      const startItem = relevant.find((item) => item.item_type === "class_start" && item.start_date);
      setClassStart(startItem?.start_date ?? calRow?.class_start ?? null);
      setItems(relevant);
      setState("ready");
    })();
    return () => {
      cancelled = true;
    };
  }, [csId]);

  return { items, classId, classStart, weeklyOff, state };
}
