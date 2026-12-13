import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

/** Form-का सुझाव सूची: विभाग, कक्षा (सक्रिय वर्ष), विषय. छनोट र टाइप दुबै गर्न मिल्छ। */

export function useSetupOptions() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [departments, setDepartments] = useState<{ ne: string; en: string | null }[]>([]);
  const [classes, setClasses] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<{ ne: string; en: string | null }[]>([]);

  useEffect(() => {
    if (!orgId) return;
    (async () => {
      const [d, c, s] = await Promise.all([
        supabase.from("departments").select("name,name_en").eq("org_id", orgId).is("archived_at", null).order("name"),
        supabase.from("classes").select("name").eq("org_id", orgId).is("archived_at", null).order("name"),
        supabase.from("subjects").select("name,name_en").eq("org_id", orgId).is("archived_at", null).order("name"),
      ]);
      setDepartments(asRows<{ name: string; name_en: string | null }>(d.data).map((x) => ({ ne: x.name, en: x.name_en })));
      setClasses([...new Set(asRows<{ name: string }>(c.data).map((x) => x.name))]);
      setSubjects(asRows<{ name: string; name_en: string | null }>(s.data).map((x) => ({ ne: x.name, en: x.name_en })));
    })();
  }, [orgId]);

  return { departments, classes, subjects };
}
