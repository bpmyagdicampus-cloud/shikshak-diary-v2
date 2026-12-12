import { supabase } from "../lib/supabase";
import { asRows } from "../lib/crud";

/** डायरी हाजिरीका लागि: class-subject को सेक्सन सूची र विद्यार्थी roster (सेक्सन वा पूरै कक्षा) */

export interface DiarySection { id: string; name: string }
export interface DiaryRosterStudent { id: string; code: string; name: string; roll: string; sectionName: string }

async function classIdOf(csId: string): Promise<string | null> {
  const cs = await supabase.from("class_subjects").select("class_id").eq("id", csId).maybeSingle();
  return (cs.data as { class_id: string } | null)?.class_id ?? null;
}

export async function loadSections(csId: string): Promise<DiarySection[]> {
  const classId = await classIdOf(csId);
  if (!classId) return [];
  const res = await supabase.from("sections").select("id,name").eq("class_id", classId).is("archived_at", null).order("name");
  return asRows<DiarySection>(res.data);
}

/** sectionId = null भए पूरै कक्षा (सबै सेक्सन) */
export async function loadDiaryRoster(csId: string, sectionId: string | null): Promise<DiaryRosterStudent[]> {
  const classId = await classIdOf(csId);
  if (!classId) return [];
  let secQ = supabase.from("sections").select("id,name").eq("class_id", classId).is("archived_at", null);
  if (sectionId) secQ = secQ.eq("id", sectionId);
  const secs = asRows<DiarySection>((await secQ).data);
  if (!secs.length) return [];
  const names = new Map(secs.map((s) => [s.id, s.name]));
  const links = await supabase.from("section_students").select("section_id,student_id").in("section_id", secs.map((s) => s.id));
  const pairs = asRows<{ section_id: string; student_id: string }>(links.data);
  if (!pairs.length) return [];
  const ids = [...new Set(pairs.map((p) => p.student_id))];
  const st = await supabase.from("students").select("id,student_code,full_name,roll_no").in("id", ids).eq("is_active", true);
  const secOf = new Map(pairs.map((p) => [p.student_id, p.section_id]));
  return asRows<{ id: string; student_code: string; full_name: string; roll_no: string | null }>(st.data)
    .map((s) => ({ id: s.id, code: s.student_code, name: s.full_name, roll: s.roll_no ?? "", sectionName: names.get(secOf.get(s.id) ?? "") ?? "" }))
    .sort((a, b) => (Number(a.roll) || 9999) - (Number(b.roll) || 9999) || a.name.localeCompare(b.name));
}
