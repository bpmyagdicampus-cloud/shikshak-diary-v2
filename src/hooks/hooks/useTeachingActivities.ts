import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import type { ActCategory } from "./useActivityCategories";

/** शिक्षणबाहेक गतिविधि: सूची, सेभ (PDF सहित), मेटाउने, प्रमाण हेर्ने */

export interface ActivityRow {
  id: string;
  categoryId: string;
  date: string;
  title: string;
  details: string;
  quantity: number;
  evidencePath: string | null;
  evidenceName: string | null;
}

export interface ActivityDraft {
  categoryId: string;
  date: string;
  title: string;
  details: string;
  quantity: number;
}

export const emptyActivity = (categoryId: string, date: string): ActivityDraft => ({ categoryId, date, title: "", details: "", quantity: 1 });

const BUCKET = "activity-evidence";
export const MAX_PDF_BYTES = 5 * 1024 * 1024;

export function useTeachingActivities() {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    const res = await supabase.from("teaching_activities").select("id,category_id,activity_date,title,details,quantity,evidence_path,evidence_name").eq("teacher_user_id", userId).order("activity_date", { ascending: false }).order("created_at", { ascending: false });
    if (res.error) setError(res.error.message);
    setRows(asRows<{ id: string; category_id: string; activity_date: string; title: string; details: string; quantity: number | string; evidence_path: string | null; evidence_name: string | null }>(res.data).map((r) => ({
      id: r.id, categoryId: r.category_id, date: r.activity_date, title: r.title, details: r.details, quantity: Number(r.quantity),
      evidencePath: r.evidence_path, evidenceName: r.evidence_name,
    })));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** सेभ: पहिले row, त्यसपछि PDF (यदि छ भने) */
  const save = async (d: ActivityDraft, id: string | null, file: File | null, oldPath: string | null): Promise<{ error: string | null }> => {
    if (!userId) return { error: "no_user" };
    const payload = { category_id: d.categoryId, activity_date: d.date, title: d.title.trim(), details: d.details.trim(), quantity: d.quantity, updated_at: new Date().toISOString() };
    let aid = id;
    if (id) {
      const u = await supabase.from("teaching_activities").update(payload).eq("id", id);
      if (u.error) return { error: u.error.message };
    } else {
      const ins = await supabase.from("teaching_activities").insert({ ...payload, teacher_user_id: userId }).select("id").single();
      if (ins.error) return { error: ins.error.message };
      aid = (ins.data as { id: string }).id;
    }
    if (file && aid) {
      if (file.type !== "application/pdf") return { error: "PDF_ONLY" };
      if (file.size > MAX_PDF_BYTES) return { error: "FILE_TOO_LARGE" };
      const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, "_");
      const path = `${userId}/${aid}/${Date.now()}_${safe}`;
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
      if (up.error) return { error: up.error.message };
      const upd = await supabase.from("teaching_activities").update({ evidence_path: path, evidence_name: file.name }).eq("id", aid);
      if (upd.error) return { error: upd.error.message };
      if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);
    }
    await reload();
    return { error: null };
  };

  const remove = async (r: ActivityRow): Promise<string | null> => {
    if (r.evidencePath) await supabase.storage.from(BUCKET).remove([r.evidencePath]);
    const res = await supabase.from("teaching_activities").delete().eq("id", r.id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  /** प्रमाण हेर्ने: ५ मिनेटको signed URL */
  const openEvidence = async (path: string): Promise<string | null> => {
    const res = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
    if (res.error || !res.data) return null;
    return res.data.signedUrl;
  };

  return { rows, loading, error, reload, save, remove, openEvidence };
}

export function unitLabel(c: ActCategory | undefined, tx: (ne: string, en: string) => string): string {
  if (!c) return "";
  return c.unit === "hours" ? tx("घण्टा", "hours") : tx("संख्या", "count");
}
