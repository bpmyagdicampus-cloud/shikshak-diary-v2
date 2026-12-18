import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

/** शिक्षण बाहेकका क्रियाकलाप: category सूची र शिक्षकको प्रविष्टि (CRUD) */

export interface ActivityCategory { id: string; code: string; nameNe: string; nameEn: string; unit: "count" | "hours"; isActive: boolean }

export interface ActivityRow {
  id: string;
  categoryId: string;
  date: string;
  title: string;
  details: string;
  quantity: number;
}

export interface ActivityDraft { categoryId: string; date: string; title: string; details: string; quantity: number }

export const emptyActivityDraft = (): ActivityDraft => ({
  categoryId: "", date: new Date().toISOString().slice(0, 10), title: "", details: "", quantity: 1,
});

export function useActivityCategories() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [categories, setCategories] = useState<ActivityCategory[]>([]);

  const reload = useCallback(async () => {
    if (!orgId) return;
    const res = await supabase.from("activity_categories").select("id,code,name_ne,name_en,unit,is_active").eq("org_id", orgId).order("name_en");
    setCategories(asRows<{ id: string; code: string; name_ne: string; name_en: string; unit: "count" | "hours"; is_active: boolean }>(res.data).map((c) => ({
      id: c.id, code: c.code, nameNe: c.name_ne, nameEn: c.name_en, unit: c.unit, isActive: c.is_active,
    })));
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const update = async (id: string, patch: { name_ne?: string; name_en?: string; unit?: "count" | "hours"; is_active?: boolean }): Promise<string | null> => {
    const res = await supabase.from("activity_categories").update(patch).eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const add = async (nameNe: string, nameEn: string, unit: "count" | "hours"): Promise<string | null> => {
    if (!orgId) return "no_campus";
    const code = nameEn.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `cat_${Date.now()}`;
    const res = await supabase.from("activity_categories").insert({ org_id: orgId, code, name_ne: nameNe.trim(), name_en: nameEn.trim(), unit });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { categories, reload, update, add };
}

export function useActivities(filterCategoryId: string) {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    let q = supabase.from("teaching_activities").select("id,category_id,activity_date,title,details,quantity").eq("teacher_user_id", userId);
    if (filterCategoryId) q = q.eq("category_id", filterCategoryId);
    const res = await q.order("activity_date", { ascending: false });
    if (res.error) setError(res.error.message);
    setRows(asRows<{ id: string; category_id: string; activity_date: string; title: string; details: string; quantity: number | string }>(res.data).map((r) => ({
      id: r.id, categoryId: r.category_id, date: r.activity_date, title: r.title, details: r.details, quantity: Number(r.quantity),
    })));
    setLoading(false);
  }, [userId, filterCategoryId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = async (d: ActivityDraft, id: string | null): Promise<string | null> => {
    const payload = { category_id: d.categoryId, activity_date: d.date, title: d.title.trim(), details: d.details.trim(), quantity: d.quantity };
    const res = id
      ? await supabase.from("teaching_activities").update(payload).eq("id", id)
      : await supabase.from("teaching_activities").insert({ ...payload, teacher_user_id: userId });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (id: string): Promise<string | null> => {
    const res = await supabase.from("teaching_activities").delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { rows, loading, error, reload, save, remove };
}
