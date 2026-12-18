import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

/** बाँकी रिमाइन्डर (गृहपृष्ठमा हाइलाइट गर्न) */
export interface PendingReminder { id: string; date: string; title: string; remindTime: string | null }

export function usePendingReminders() {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [items, setItems] = useState<PendingReminder[]>([]);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    const res = await supabase.from("teacher_notes").select("id,note_date,title,remind_time").eq("owner_user_id", userId).eq("category", "reminder").eq("reminder_status", "pending").order("note_date").order("remind_time");
    setItems(asRows<{ id: string; note_date: string; title: string; remind_time: string | null }>(res.data).map((r) => ({
      id: r.id, date: r.note_date, title: r.title, remindTime: r.remind_time ? r.remind_time.slice(0, 5) : null,
    })));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { items, loading, reload };
}
