import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import type { NoteCategory } from "../lib/noteCategories";

/** नोट र रिमाइन्डर: सूची, थप्ने/सम्पादन, मेटाउने, रिमाइन्डर स्थिति */

export interface NoteRow {
  id: string;
  date: string;
  category: NoteCategory;
  title: string;
  details: string;
  agenda: string;
  discussion: string;
  decisions: string;
  remindTime: string | null;
  reminderStatus: "pending" | "done" | null;
}

export interface NoteDraft {
  date: string;
  category: NoteCategory;
  title: string;
  details: string;
  agenda: string;
  discussion: string;
  decisions: string;
  remindTime: string;
  reminderStatus: "pending" | "done";
}

export const emptyNote = (): NoteDraft => ({
  date: new Date().toISOString().slice(0, 10), category: "important", title: "", details: "", agenda: "", discussion: "", decisions: "", remindTime: "", reminderStatus: "pending",
});

export function useTeacherNotes() {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const [rows, setRows] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    const res = await supabase.from("teacher_notes").select("id,note_date,category,title,details,agenda,discussion,decisions,remind_time,reminder_status").eq("owner_user_id", userId).order("note_date", { ascending: false }).order("created_at", { ascending: false });
    if (res.error) setError(res.error.message);
    setRows(asRows<{ id: string; note_date: string; category: NoteCategory; title: string; details: string; agenda: string; discussion: string; decisions: string; remind_time: string | null; reminder_status: "pending" | "done" | null }>(res.data).map((r) => ({
      id: r.id, date: r.note_date, category: r.category, title: r.title, details: r.details, agenda: r.agenda, discussion: r.discussion, decisions: r.decisions,
      remindTime: r.remind_time ? r.remind_time.slice(0, 5) : null, reminderStatus: r.reminder_status,
    })));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const payloadOf = (d: NoteDraft) => ({
    note_date: d.date,
    category: d.category,
    title: d.title.trim(),
    details: d.category === "meeting" ? "" : d.details.trim(),
    agenda: d.category === "meeting" ? d.agenda.trim() : "",
    discussion: d.category === "meeting" ? d.discussion.trim() : "",
    decisions: d.category === "meeting" ? d.decisions.trim() : "",
    remind_time: d.category === "reminder" && d.remindTime ? d.remindTime : null,
    reminder_status: d.category === "reminder" ? d.reminderStatus : null,
    updated_at: new Date().toISOString(),
  });

  const save = async (d: NoteDraft, id: string | null): Promise<string | null> => {
    if (!userId) return "no_user";
    const res = id
      ? await supabase.from("teacher_notes").update(payloadOf(d)).eq("id", id)
      : await supabase.from("teacher_notes").insert({ ...payloadOf(d), owner_user_id: userId });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (id: string): Promise<string | null> => {
    const res = await supabase.from("teacher_notes").delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const toggleDone = async (r: NoteRow): Promise<string | null> => {
    if (r.category !== "reminder") return null;
    const next = r.reminderStatus === "done" ? "pending" : "done";
    const res = await supabase.from("teacher_notes").update({ reminder_status: next, updated_at: new Date().toISOString() }).eq("id", r.id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { rows, loading, error, reload, save, remove, toggleDone };
}
