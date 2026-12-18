import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

/** शिक्षणबाहेक गतिविधिका category: सूची, थप्ने, सम्पादन, सक्रिय/निष्क्रिय, मेटाउने */

export type ActUnit = "count" | "hours";
export interface ActCategory { id: string; code: string; nameNe: string; nameEn: string; unit: ActUnit; isSystem: boolean; isActive: boolean }

export function useActivityCategories() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [items, setItems] = useState<ActCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    const res = await supabase.from("activity_categories").select("id,code,name_ne,name_en,unit,is_system,is_active").eq("org_id", orgId).order("is_system", { ascending: false }).order("name_en");
    if (res.error) setError(res.error.message);
    setItems(asRows<{ id: string; code: string; name_ne: string; name_en: string; unit: ActUnit; is_system: boolean; is_active: boolean }>(res.data).map((c) => ({
      id: c.id, code: c.code, nameNe: c.name_ne, nameEn: c.name_en, unit: c.unit, isSystem: c.is_system, isActive: c.is_active,
    })));
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const add = async (ne: string, en: string, unit: ActUnit): Promise<string | null> => {
    if (!orgId) return "no_campus";
    const code = en.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `cat_${Date.now()}`;
    const res = await supabase.from("activity_categories").insert({ org_id: orgId, code, name_ne: ne.trim(), name_en: en.trim(), unit });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const update = async (id: string, patch: { name_ne?: string; name_en?: string; unit?: ActUnit; is_active?: boolean }): Promise<string | null> => {
    const res = await supabase.from("activity_categories").update(patch).eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (id: string): Promise<string | null> => {
    const res = await supabase.from("activity_categories").delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { items, loading, error, reload, add, update, remove };
}
