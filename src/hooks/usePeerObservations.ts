import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { totalOf } from "../lib/peerScore";

/** सहकर्मी अवलोकन: मैले गरेका, मलाई गरिएका, सेभ/सम्पादन/मेटाउने, र उत्तर पठाउने */

export interface PeerForm {
  observedId: string;
  date: string;
  department: string;
  classLevel: string;
  subject: string;
  topic: string;
  duration: string;
  studentsCount: number;
  scores: number[];
  strengths: string;
  improvements: string;
  suggestions: string;
  overallRemarks: string;
}

export interface PeerRow {
  id: string;
  observerId: string;
  observedId: string;
  date: string;
  department: string;
  classLevel: string;
  subject: string;
  topic: string;
  duration: string;
  studentsCount: number;
  scores: number[];
  total: number;
  strengths: string;
  improvements: string;
  suggestions: string;
  overallRemarks: string;
  reply: string | null;
}

export const emptyPeer = (observedId: string): PeerForm => ({
  observedId, date: new Date().toISOString().slice(0, 10), department: "", classLevel: "", subject: "", topic: "",
  duration: "", studentsCount: 0, scores: Array(10).fill(3), strengths: "", improvements: "", suggestions: "", overallRemarks: "",
});

interface Db {
  id: string; observer_user_id: string; observed_user_id: string; observation_date: string; department: string; class_level: string;
  subject: string; topic: string; duration: string; students_count: number; scores: number[]; total: number;
  strengths: string; improvements: string; suggestions: string; overall_remarks: string;
}

const toRow = (r: Db, reply: string | null): PeerRow => ({
  id: r.id, observerId: r.observer_user_id, observedId: r.observed_user_id, date: r.observation_date, department: r.department,
  classLevel: r.class_level, subject: r.subject, topic: r.topic, duration: r.duration, studentsCount: r.students_count,
  scores: r.scores ?? [], total: r.total, strengths: r.strengths, improvements: r.improvements, suggestions: r.suggestions,
  overallRemarks: r.overall_remarks, reply,
});

export function usePeerObservations() {
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [conducted, setConducted] = useState<PeerRow[]>([]);
  const [received, setReceived] = useState<PeerRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    const res = await supabase.from("peer_observations").select("*").or(`observer_user_id.eq.${userId},observed_user_id.eq.${userId}`).order("observation_date", { ascending: false });
    if (res.error) { setError(res.error.message); setLoading(false); return; }
    const all = asRows<Db>(res.data);
    const ids = all.map((r) => r.id);
    const rep = ids.length ? await supabase.from("peer_observation_replies").select("observation_id,reply").in("observation_id", ids) : { data: [], error: null };
    const replies = new Map(asRows<{ observation_id: string; reply: string }>(rep.data).map((x) => [x.observation_id, x.reply]));
    const rows = all.map((r) => toRow(r, replies.get(r.id) ?? null));
    setConducted(rows.filter((r) => r.observerId === userId));
    setReceived(rows.filter((r) => r.observedId === userId));
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = async (f: PeerForm, id: string | null): Promise<string | null> => {
    if (!userId || !orgId) return "no_campus";
    const payload = {
      observed_user_id: f.observedId, observation_date: f.date, department: f.department.trim(), class_level: f.classLevel.trim(),
      subject: f.subject.trim(), topic: f.topic.trim(), duration: f.duration.trim(), students_count: f.studentsCount,
      scores: f.scores, total: totalOf(f.scores), strengths: f.strengths.trim(), improvements: f.improvements.trim(),
      suggestions: f.suggestions.trim(), overall_remarks: f.overallRemarks.trim(), updated_at: new Date().toISOString(),
    };
    const res = id
      ? await supabase.from("peer_observations").update(payload).eq("id", id)
      : await supabase.from("peer_observations").insert({ ...payload, observer_user_id: userId, org_id: orgId });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  const remove = async (id: string): Promise<string | null> => {
    const res = await supabase.from("peer_observations").delete().eq("id", id);
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  /** अवलोकित शिक्षकको उत्तर (पहिलो पटक insert, पछि update) */
  const reply = async (observationId: string, text: string): Promise<string | null> => {
    if (!text.trim()) return "empty";
    const res = await supabase.from("peer_observation_replies").upsert({ observation_id: observationId, reply: text.trim(), updated_at: new Date().toISOString() }, { onConflict: "observation_id" });
    if (res.error) return res.error.message;
    await reload();
    return null;
  };

  return { conducted, received, loading, error, reload, save, remove, reply };
}

export async function loadPeerForm(id: string): Promise<PeerForm | null> {
  const res = await supabase.from("peer_observations").select("*").eq("id", id).maybeSingle();
  if (!res.data) return null;
  const r = res.data as Db;
  return {
    observedId: r.observed_user_id, date: r.observation_date, department: r.department, classLevel: r.class_level, subject: r.subject,
    topic: r.topic, duration: r.duration, studentsCount: r.students_count, scores: r.scores, strengths: r.strengths,
    improvements: r.improvements, suggestions: r.suggestions, overallRemarks: r.overall_remarks,
  };
}

/** संस्थाका सक्रिय शिक्षक (अवलोकित व्यक्ति छान्न) */
export async function loadOrgTeachers(orgId: string): Promise<{ id: string; name: string }[]> {
  const m = await supabase.from("memberships").select("user_id").eq("org_id", orgId).eq("is_active", true);
  const ids = [...new Set(asRows<{ user_id: string }>(m.data).map((x) => x.user_id))];
  if (!ids.length) return [];
  const p = await supabase.from("profiles").select("id,full_name,email").in("id", ids);
  return asRows<{ id: string; full_name: string; email: string }>(p.data).map((x) => ({ id: x.id, name: x.full_name || x.email })).sort((a, b) => a.name.localeCompare(b.name));
}
