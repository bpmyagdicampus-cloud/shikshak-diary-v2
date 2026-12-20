import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { parseStudentFile, type ImportRow } from "../lib/studentsExcel";
import { buildStudentCodePrefix, STUDENT_DEFAULT_PASSWORD, studentEmailOf } from "../lib/studentAuth";
import { type ClassLite, type SectionLite, type StudentDraft, type StudentRow, type YearLite } from "../components/students/studentTypes";

/** विद्यार्थी डाटा logic: लोड, थप्ने, सम्पादन, SQC, लगइन माग, सक्रिय/निष्क्रिय, मेटाउने, Excel import.
 *  Supabase query उस्तै; केवल ठाउँ सरेको। */

interface RowDb {
  id: string; student_code: string; full_name: string; roll_no: string | null; address: string; phone: string;
  guardian_name: string; guardian_phone: string; login_requested: boolean; user_id: string | null; is_active: boolean;
}

export interface ImportChecked { row: ImportRow; error: string | null }

export function useStudents() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [years, setYears] = useState<YearLite[]>([]);
  const [classes, setClasses] = useState<ClassLite[]>([]);
  const [sections, setSections] = useState<SectionLite[]>([]);
  const [rows, setRows] = useState<StudentRow[]>([]);

  const activeYearId = useMemo(() => years.find((y) => y.is_active)?.id ?? null, [years]);
  const activeClasses = useMemo(() => classes.filter((c) => c.academic_year_id === activeYearId), [classes, activeYearId]);
  const activeSections = useMemo(() => sections.filter((s) => activeClasses.some((c) => c.id === s.class_id)), [sections, activeClasses]);

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    try {
      const y = await supabase.from("academic_years").select("id,name,is_active").eq("org_id", orgId).is("archived_at", null).order("name");
      if (y.error) throw new Error(y.error.message);
      const yl = asRows<YearLite>(y.data);
      setYears(yl);

      const c = await supabase.from("classes").select("id,name,academic_year_id").eq("org_id", orgId).is("archived_at", null).order("name");
      if (c.error) throw new Error(c.error.message);
      const cl = asRows<ClassLite>(c.data);
      setClasses(cl);
      let sl: SectionLite[] = [];
      if (cl.length) {
        const s = await supabase.from("sections").select("id,name,class_id").in("class_id", cl.map((x) => x.id)).is("archived_at", null).order("name");
        if (s.error) throw new Error(s.error.message);
        sl = asRows<SectionLite>(s.data);
      }
      setSections(sl);

      const st = await supabase
        .from("students")
        .select("id,student_code,full_name,roll_no,address,phone,guardian_name,guardian_phone,login_requested,user_id,is_active")
        .eq("org_id", orgId)
        .order("student_code");
      if (st.error) throw new Error(st.error.message);
      const db = asRows<RowDb>(st.data);
      const ids = db.map((r) => r.id);
      const ss = ids.length ? await supabase.from("section_students").select("student_id,section_id,is_sqc_rep").in("student_id", ids) : { data: [], error: null };
      if (ss.error) throw new Error(ss.error.message);
      const link = new Map<string, { section_id: string; is_sqc_rep: boolean }>();
      asRows<{ student_id: string; section_id: string; is_sqc_rep: boolean }>(ss.data).forEach((x) => link.set(x.student_id, { section_id: x.section_id, is_sqc_rep: x.is_sqc_rep }));

      const yearName = new Map(yl.map((y) => [y.id, y.name]));
      setRows(
        db.map((r) => {
          const l = link.get(r.id) ?? null;
          const sec = l ? sl.find((x) => x.id === l.section_id) : undefined;
          const cls = sec ? cl.find((x) => x.id === sec.class_id) : undefined;
          const yId = cls?.academic_year_id ?? null;
          return {
            id: r.id, code: r.student_code, name: r.full_name, roll: r.roll_no ?? "", address: r.address, phone: r.phone,
            guardianName: r.guardian_name, guardianPhone: r.guardian_phone, loginRequested: r.login_requested, hasLogin: !!r.user_id, active: r.is_active,
            classId: cls?.id ?? null, sectionId: l?.section_id ?? null, yearId: yId,
            classLabel: cls?.name ?? "", sectionLabel: sec?.name ?? "", yearLabel: yId ? (yearName.get(yId) ?? "") : "",
            isSqcRep: l?.is_sqc_rep ?? false,
          };
        })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nextCodeForClass = async (classId: string): Promise<string> => {
    const cls = classes.find((c) => c.id === classId);
    const yr = years.find((y) => y.id === (cls?.academic_year_id ?? activeYearId));
    const prefix = buildStudentCodePrefix(yr?.name ?? "", cls?.name ?? "");
    const { data } = await supabase
      .from("students")
      .select("student_code")
      .eq("org_id", orgId ?? "")
      .ilike("student_code", `${prefix}%`);
    const max = asRows<{ student_code: string }>(data).reduce((m, r) => {
      const code = r.student_code.toLowerCase();
      if (!code.startsWith(prefix)) return m;
      const tail = code.slice(prefix.length);
      const num = /^\d+$/.test(tail) ? Number(tail) : 0;
      return Math.max(m, num);
    }, 0);
    return `${prefix}${String(max + 1).padStart(4, "0")}`;
  };

  const provisionLoginById = async (studentId: string, code: string, name: string, phone: string): Promise<string | null> => {
    if (!orgId) return "no campus";
    const { data, error: fnErr } = await supabase.functions.invoke("create-user", {
      body: {
        email: studentEmailOf(code),
        full_name: name,
        phone: phone || undefined,
        role: "student",
        org_id: orgId,
        password: STUDENT_DEFAULT_PASSWORD,
      },
    });
    if (fnErr) return fnErr.message;
    const res = data as { ok?: boolean; user_id?: string; error?: string } | null;
    if (!res?.ok || !res.user_id) return res?.error || "Could not create login";
    const upd = await supabase.from("students").update({ user_id: res.user_id, login_requested: true }).eq("id", studentId);
    if (upd.error) return upd.error.message;
    return null;
  };

  const addStudent = async (d: StudentDraft): Promise<string | null> => {
    if (!orgId) return "no campus";
    if (!d.name.trim()) return "name";
    const code = await nextCodeForClass(d.classId);
    const ins = await supabase
      .from("students")
      .insert({
        org_id: orgId, student_code: code, full_name: d.name.trim(), roll_no: d.roll.trim() || null,
        address: d.address.trim(), phone: d.phone.trim(), guardian_name: d.guardianName.trim(), guardian_phone: d.guardianPhone.trim(),
        login_requested: d.loginRequested,
      })
      .select("id")
      .single();
    if (ins.error) return ins.error.message;
    const sid = (ins.data as { id: string }).id;
    let targetSectionId = d.sectionId;
    if (!targetSectionId && d.classId) {
      const secs = sections.filter((s) => s.class_id === d.classId);
      if (secs.length === 1) targetSectionId = secs[0].id;
    }
    if (targetSectionId) {
      const link = await supabase.from("section_students").insert({ section_id: targetSectionId, student_id: sid });
      if (link.error) return link.error.message;
    }
    if (d.loginRequested) {
      const lErr = await provisionLoginById(sid, code, d.name.trim(), d.phone.trim());
      if (lErr) {
        await refresh();
        return `Student ${code} saved, but login creation failed: ${lErr}`;
      }
    }
    await refresh();
    return null;
  };

  const saveEdit = async (id: string, d: StudentDraft, okMsg: string): Promise<boolean> => {
    const ok = await writeOp(async () => {
      const upd = await supabase.from("students").update({
        full_name: d.name.trim(), roll_no: d.roll.trim() || null, address: d.address.trim(), phone: d.phone.trim(),
        guardian_name: d.guardianName.trim(), guardian_phone: d.guardianPhone.trim(), login_requested: d.loginRequested,
      }).eq("id", id);
      if (upd.error) return upd;

      // Update section/class assignment if changed
      let targetSectionId = d.sectionId;
      if (!targetSectionId && d.classId) {
        const secs = sections.filter((s) => s.class_id === d.classId);
        if (secs.length === 1) targetSectionId = secs[0].id;
      }
      const existing = rows.find((r) => r.id === id);
      const prevSectionId = existing?.sectionId ?? "";
      if (targetSectionId !== prevSectionId) {
        if (prevSectionId) {
          await supabase.from("section_students").delete().eq("student_id", id).eq("section_id", prevSectionId);
        }
        if (targetSectionId) {
          const ins = await supabase.from("section_students").insert({ section_id: targetSectionId, student_id: id });
          if (ins.error) return ins;
        }
      }
      if (d.loginRequested && existing && !existing.hasLogin) {
        const lErr = await provisionLoginById(id, existing.code, d.name.trim(), d.phone.trim());
        if (lErr) return { error: { message: lErr } };
      }
      return upd;
    }, okMsg);
    if (ok) await refresh();
    return ok;
  };

  const patch = async (id: string, values: Record<string, unknown>, okMsg: string) => {
    await writeOp(() => supabase.from("students").update(values).eq("id", id), okMsg);
    await refresh();
  };

  /** SQC प्रतिनिधि: कक्षामा अधिकतम २ — database trigger ले सीमा जाँच्छ */
  const toggleSqc = async (s: StudentRow): Promise<string | null> => {
    if (!s.sectionId) return "section";
    const res = await supabase.from("section_students").update({ is_sqc_rep: !s.isSqcRep }).eq("section_id", s.sectionId).eq("student_id", s.id);
    if (res.error) return res.error.message;
    await refresh();
    return null;
  };

  const removeStudent = async (s: StudentRow, okMsg: string) => {
    await writeOp(() => supabase.from("students").delete().eq("id", s.id), okMsg);
    await refresh();
  };

  /** Excel पूर्वावलोकन: सक्रिय वर्षको कक्षा/सेक्सनसँग मिलान */
  const prepareImport = async (file: File): Promise<ImportChecked[]> => {
    const rowsIn = await parseStudentFile(file);
    const existing = new Map<string, Set<string>>();
    const sr = await supabase.from("section_students").select("section_id,students(roll_no)");
    asRows<{ section_id: string; students: { roll_no: string | null } | null }>(sr.data).forEach((x) => {
      const set = existing.get(x.section_id) ?? new Set<string>();
      if (x.students?.roll_no) set.add(x.students.roll_no);
      existing.set(x.section_id, set);
    });
    const seen = new Set<string>();
    return rowsIn.map((row) => {
      let error: string | null = null;
      const cls = activeClasses.find((c) => c.name.trim().toLowerCase() === row.className.trim().toLowerCase());
      if (!row.name) error = "name";
      else if (!cls) error = `class:${row.className || "—"}`;
      else {
        const secs = activeSections.filter((s) => s.class_id === cls.id);
        const sec = row.sectionName ? secs.find((s) => s.name.trim().toLowerCase() === row.sectionName.trim().toLowerCase()) : secs.length === 1 ? secs[0] : undefined;
        if (!sec) error = "section";
        else if (row.rollNo) {
          const key = `${sec.id}|${row.rollNo}`;
          if (existing.get(sec.id)?.has(row.rollNo) || seen.has(key)) error = "roll";
          seen.add(key);
        }
      }
      return { row, error };
    });
  };

  const runImport = async (valid: ImportChecked[]): Promise<number> => {
    if (!orgId) return 0;
    const { data } = await supabase.from("students").select("student_code").eq("org_id", orgId);
    let n = asRows<{ student_code: string }>(data).reduce((m, r) => Math.max(m, Number(r.student_code.replace(/\D/g, "")) || 0), 0);
    const toInsert = valid.map(({ row }) => {
      n += 1;
      return {
        org_id: orgId, student_code: `ST${String(n).padStart(5, "0")}`, full_name: row.name, roll_no: row.rollNo || null,
        address: row.address, phone: row.phone, guardian_name: row.guardianName, guardian_phone: row.guardianPhone, login_requested: row.loginRequested,
      };
    });
    const ins = await supabase.from("students").insert(toInsert).select("id,student_code");
    if (ins.error) throw new Error(ins.error.message);
    const byCode = new Map(asRows<{ id: string; student_code: string }>(ins.data).map((x) => [x.student_code, x.id]));
    const links = valid.map(({ row }, i) => {
      const cls = activeClasses.find((c) => c.name.trim().toLowerCase() === row.className.trim().toLowerCase())!;
      const secs = activeSections.filter((s) => s.class_id === cls.id);
      const sec = row.sectionName ? secs.find((s) => s.name.trim().toLowerCase() === row.sectionName.trim().toLowerCase())! : secs[0];
      return { section_id: sec.id, student_id: byCode.get(toInsert[i].student_code)! };
    });
    const link = await supabase.from("section_students").insert(links);
    if (link.error) throw new Error(link.error.message);
    await refresh();
    return valid.length;
  };

  /** विद्यार्थीको डिफल्ट लगइन अकाउन्ट (ID = student_code, password = student@1234) बनाउने */
  const createStudentLogin = async (s: StudentRow): Promise<{ ok: boolean; error?: string; password?: string }> => {
    if (!orgId) return { ok: false, error: "no campus" };
    const email = studentEmailOf(s.code);
    const { data, error: fnErr } = await supabase.functions.invoke("create-user", {
      body: {
        email,
        full_name: s.name,
        phone: s.phone || undefined,
        role: "student",
        org_id: orgId,
        password: STUDENT_DEFAULT_PASSWORD,
      },
    });
    if (fnErr) return { ok: false, error: fnErr.message };
    const res = data as { ok?: boolean; user_id?: string; error?: string } | null;
    if (!res?.ok || !res.user_id) return { ok: false, error: res?.error || "Could not create login" };

    const upd = await supabase
      .from("students")
      .update({ user_id: res.user_id, login_requested: false })
      .eq("id", s.id);
    if (upd.error) return { ok: false, error: upd.error.message };

    await refresh();
    return { ok: true, password: STUDENT_DEFAULT_PASSWORD };
  };

  return {
    loading, error, years, activeYearId, classes, sections, activeClasses, activeSections, rows,
    reload: refresh, addStudent, saveEdit, patch, toggleSqc, removeStudent, createStudentLogin, prepareImport, runImport,
  };
}
