import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { todayIso, addDays } from "../lib/calendarDays";

/** गृहपृष्ठका थप विवरण: क्याम्पस कार्ड, आजका कक्षा, कक्षा प्रगति, र आगामी कार्यक्रम */

export interface CampusInfo { name: string; nameEn: string | null; address: string; addressEn: string | null; phone: string; email: string; website: string; logoUrl: string | null }
export interface TodayClass { id: string; label: string; topic: string; lh: number }
export interface ClassProgressRow { id: string; label: string; done: number; planned: number }
export interface UpcomingEvent { id: string; title: string; date: string; endDate: string | null; type: string }

export function useCampusInfo(): CampusInfo | null {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [info, setInfo] = useState<CampusInfo | null>(null);
  useEffect(() => {
    if (!orgId) return;
    supabase.from("organizations").select("name,name_en,address,address_en,phone,email,website,logo_url").eq("id", orgId).maybeSingle().then(({ data }) => {
      const d = data as { name: string; name_en: string | null; address: string | null; address_en: string | null; phone: string | null; email: string | null; website: string | null; logo_url: string | null } | null;
      setInfo(d ? { name: d.name, nameEn: d.name_en, address: d.address ?? "", addressEn: d.address_en, phone: d.phone ?? "", email: d.email ?? "", website: d.website ?? "", logoUrl: d.logo_url } : null);
    });
  }, [orgId]);
  return info;
}

/** class-subject को लेबल: कक्षा · विषय */
async function labelsFor(csIds: string[]): Promise<Map<string, { label: string; total: number }>> {
  const out = new Map<string, { label: string; total: number }>();
  if (!csIds.length) return out;
  const cs = await supabase.from("class_subjects").select("id,class_id,subject_id,total_lh").in("id", csIds);
  const rows = asRows<{ id: string; class_id: string; subject_id: string; total_lh: number | string }>(cs.data);
  const cIds = [...new Set(rows.map((r) => r.class_id))];
  const sIds = [...new Set(rows.map((r) => r.subject_id))];
  const [cl, sj] = await Promise.all([
    cIds.length ? supabase.from("classes").select("id,name").in("id", cIds) : Promise.resolve({ data: [], error: null }),
    sIds.length ? supabase.from("subjects").select("id,name").in("id", sIds) : Promise.resolve({ data: [], error: null }),
  ]);
  const cm = new Map(asRows<{ id: string; name: string }>(cl.data).map((x) => [x.id, x.name]));
  const sm = new Map(asRows<{ id: string; name: string }>(sj.data).map((x) => [x.id, x.name]));
  rows.forEach((r) => out.set(r.id, { label: `${cm.get(r.class_id) ?? "—"} · ${sm.get(r.subject_id) ?? "—"}`, total: Number(r.total_lh) }));
  return out;
}

export function useTodayClasses(userId: string | null): TodayClass[] {
  const [items, setItems] = useState<TodayClass[]>([]);
  useEffect(() => {
    if (!userId) return;
    (async () => {
      const res = await supabase.from("diary_entries").select("id,class_subject_id,lh,topic").eq("teacher_user_id", userId).eq("entry_date", todayIso()).order("created_at");
      const rows = asRows<{ id: string; class_subject_id: string; lh: number | string; topic: string }>(res.data);
      const labels = await labelsFor([...new Set(rows.map((r) => r.class_subject_id))]);
      setItems(rows.map((r) => ({ id: r.id, label: labels.get(r.class_subject_id)?.label ?? "—", topic: r.topic, lh: Number(r.lh) })));
    })();
  }, [userId]);
  return items;
}

export function useClassProgress(userId: string | null): ClassProgressRow[] {
  const [rows, setRows] = useState<ClassProgressRow[]>([]);
  useEffect(() => {
    if (!userId) return;
    (async () => {
      const cs = await supabase.from("class_subjects").select("id").eq("teacher_user_id", userId).is("archived_at", null);
      const ids = asRows<{ id: string }>(cs.data).map((x) => x.id);
      if (!ids.length) return setRows([]);
      const [labels, ents] = await Promise.all([
        labelsFor(ids),
        supabase.from("diary_entries").select("class_subject_id,lh").eq("teacher_user_id", userId).in("class_subject_id", ids),
      ]);
      const done = new Map<string, number>();
      asRows<{ class_subject_id: string; lh: number | string }>(ents.data).forEach((e) => done.set(e.class_subject_id, (done.get(e.class_subject_id) ?? 0) + Number(e.lh)));
      setRows(ids.map((id) => ({ id, label: labels.get(id)?.label ?? "—", done: done.get(id) ?? 0, planned: labels.get(id)?.total ?? 0 })));
    })();
  }, [userId]);
  return rows;
}

export function useUpcomingEvents(): UpcomingEvent[] {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [items, setItems] = useState<UpcomingEvent[]>([]);
  useEffect(() => {
    if (!orgId) return;
    const today = todayIso();
    supabase.from("calendar_events").select("id,title,event_type,start_date,end_date").eq("org_id", orgId).eq("is_active", true)
      .gte("start_date", today).lte("start_date", addDays(today, 30)).order("start_date").limit(6)
      .then(({ data }) => setItems(asRows<{ id: string; title: string; event_type: string; start_date: string; end_date: string | null }>(data).map((e) => ({
        id: e.id, title: e.title, date: e.start_date, endDate: e.end_date, type: e.event_type,
      }))));
  }, [orgId]);
  return items;
}
