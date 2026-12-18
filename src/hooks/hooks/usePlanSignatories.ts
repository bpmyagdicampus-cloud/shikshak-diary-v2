import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";

/** हस्ताक्षरका नाम: विषय शिक्षक (class-subject), विभागीय प्रमुख, क्याम्पस प्रमुख */
export function usePlanSignatories(csId: string | null) {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [names, setNames] = useState({ teacher: "", hod: "", chief: "" });

  useEffect(() => {
    if (!orgId || !csId) return;
    let cancelled = false;
    (async () => {
      const cs = await supabase.from("class_subjects").select("class_id,teacher_user_id").eq("id", csId).maybeSingle();
      const row = cs.data as { class_id: string; teacher_user_id: string | null } | null;
      const org = await supabase.from("organizations").select("head_name").eq("id", orgId).maybeSingle();
      const chief = (org.data as { head_name: string | null } | null)?.head_name ?? "";
      let teacher = "";
      if (row?.teacher_user_id) {
        const p = await supabase.from("profiles").select("full_name,email").eq("id", row.teacher_user_id).maybeSingle();
        const pr = p.data as { full_name: string; email: string } | null;
        teacher = pr ? pr.full_name || pr.email : "";
      }
      let hod = "";
      if (row) {
        const cl = await supabase.from("classes").select("department_id").eq("id", row.class_id).maybeSingle();
        const deptId = (cl.data as { department_id: string } | null)?.department_id;
        if (deptId) {
          const m = await supabase.from("memberships").select("user_id").eq("org_id", orgId).eq("department_id", deptId).eq("role", "department_head").eq("is_active", true).limit(1).maybeSingle();
          const uid = (m.data as { user_id: string } | null)?.user_id;
          if (uid) {
            const p = await supabase.from("profiles").select("full_name,email").eq("id", uid).maybeSingle();
            const pr = p.data as { full_name: string; email: string } | null;
            hod = pr ? pr.full_name || pr.email : "";
          }
        }
      }
      if (!cancelled) setNames({ teacher, hod, chief });
    })();
    return () => { cancelled = true; };
  }, [orgId, csId]);

  return names;
}
