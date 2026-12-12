import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { displayDate } from "../../lib/dates";

/** शैक्षिक क्यालेन्डरको तालिका (Unit plan को तलमा): विभाग + सक्रिय वर्ष अनुसार */

interface Item { id: string; item_type: string; title: string; start_date: string; end_date: string; notes: string }

export default function AcademicCalendarTable({ csId }: { csId: string }) {
  const { tx } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const [items, setItems] = useState<Item[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "none" | "ready">("idle");

  useEffect(() => {
    if (!csId) return;
    let cancelled = false;
    (async () => {
      setStatus("loading");
      const cs = await supabase.from("class_subjects").select("class_id").eq("id", csId).maybeSingle();
      const classId = (cs.data as { class_id: string } | null)?.class_id;
      const cl = classId ? await supabase.from("classes").select("department_id,academic_year_id").eq("id", classId).maybeSingle() : null;
      const c = (cl?.data ?? null) as { department_id: string; academic_year_id: string } | null;
      if (!c) return !cancelled && setStatus("none");
      const cal = await supabase.from("academic_calendars").select("id").eq("department_id", c.department_id).eq("academic_year_id", c.academic_year_id).eq("status", "published").maybeSingle();
      const calId = (cal.data as { id: string } | null)?.id;
      if (!calId) return !cancelled && setStatus("none");
      const it = await supabase.from("academic_calendar_items").select("id,item_type,title,start_date,end_date,notes").eq("calendar_id", calId).order("start_date");
      if (cancelled) return;
      setItems(asRows<Item>(it.data));
      setStatus("ready");
    })();
    return () => { cancelled = true; };
  }, [csId]);

  if (status === "none" || status === "idle") {
    return <p className="helper">{tx("प्रकाशित शैक्षिक कार्यतालिका छैन।", "No published academic calendar.")}</p>;
  }
  return (
    <div className="card overflow-hidden p-0">
      <div className="border-b border-slate-200 px-4 py-3 card-title">{tx("शैक्षिक क्यालेन्डर", "Academic calendar")}</div>
      <table className="tbl">
        <thead><tr><th>{tx("क्रियाकलाप", "Activity")}</th><th>{tx("टिप्पणी", "Note")}</th><th>{tx("सुरु", "From")}</th><th>{tx("अन्त्य", "To")}</th></tr></thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="font-medium">{i.title}</td>
              <td className="helper">{i.notes || "—"}</td>
              <td className="num whitespace-nowrap">{displayDate(i.start_date, datePref)}</td>
              <td className="num whitespace-nowrap">{displayDate(i.end_date, datePref)}</td>
            </tr>
          ))}
          {status === "loading" && <tr><td colSpan={4}><div className="skeleton h-6 w-full" /></td></tr>}
        </tbody>
      </table>
    </div>
  );
}
