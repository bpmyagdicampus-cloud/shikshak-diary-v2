import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

/** मूल्याङ्कन प्रकार (प्रति क्याम्पस): सूची, थप्ने, सम्पादन, सक्रिय/निष्क्रिय, मेटाउने */

export interface AssessType { id: string; code: string; nameNe: string; nameEn: string; isSystem: boolean; isActive: boolean }

export function useAssessmentTypes() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [types, setTypes] = useState<AssessType[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    const res = await supabase.from("assessment_types").select("id,code,name_ne,name_en,is_system,is_active").eq("org_id", orgId).order("is_system", { ascending: false }).order("name_en");
    if (res.error) setError(res.error.message);
    setTypes(asRows<{ id: string; code: string; name_ne: string; name_en: string; is_system: boolean; is_active: boolean }>(res.data).map((t) => ({
      id: t.id, code: t.code, nameNe: t.name_ne, nameEn: t.name_en, isSystem: t.is_system, isActive: t.is_active,
    })));
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const add = async (nameNe: string, nameEn: string): Promise<string | null> => {
    if (!orgId) return "no_campus";
    const code = nameEn.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `type_${Date.now()}`;
    const res = await supabase.from("assessment_types").insert({ org_id: orgId, code, name_ne: nameNe.trim(), name_en: nameEn.trim() });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const update = async (id: string, patch: { name_ne?: string; name_en?: string; is_active?: boolean }): Promise<string | null> => {
    const res = await supabase.from("assessment_types").update(patch).eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (id: string): Promise<string | null> => {
    const res = await supabase.from("assessment_types").delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { types, loading, error, reload, add, update, remove };
}
