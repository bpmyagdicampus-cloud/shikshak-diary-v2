import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";

/** सक्रिय शैक्षिक वर्षको मिति प्रणाली (BS वा AD). पूर्वनिर्धारित BS */
export function useActiveYearSystem(orgId: string | null): "bs" | "ad" {
  const [system, setSystem] = useState<"bs" | "ad">("bs");

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    supabase
      .from("academic_years")
      .select("calendar_system")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .is("archived_at", null)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        const v = (data as { calendar_system: "bs" | "ad" } | null)?.calendar_system;
        setSystem(v === "ad" ? "ad" : "bs");
      });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return system;
}
