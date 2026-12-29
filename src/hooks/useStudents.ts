import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { parseStudentFile, type ImportRow } from "../lib/studentsExcel";
import { buildStudentCodePrefix, STUDENT_DEFAULT_PASSWORD, studentEmailOf } from "../lib/studentAuth";
import { type ClassLite, type SectionLite, type StudentDraft, type StudentRow, type YearLite } from "../components/students/studentTypes";

/** विद्यार्थी डाटा logic (v40 विस्तारित फिल्ड सहित): लोड, थप्ने, सम्पादन, SQC, लगइन, Excel import */

const BASE_COLS = "id,student_code,full_name,roll_no,address,phone,guardian_name,guardian_phone,login_requested,user_id,is_active";
const EXT_COLS =
  `${BASE_COLS},reg_date_bs,emis_code,first_name,middle_name,last_name,name_ne,ethnicity,nationality,gender,dob_bs,dob_ad,blood_group,house_phone,email,` +
  `perm_province,perm_district,perm_palika,perm_ward,temp_province,temp_district,temp_palika,temp_ward,temp_address,temp_same_as_perm,` +
  `father_name,father_phone,mother_name,mother_phone,local_guardian_name,local_guardian_phone,local_guardian_relation,local_guardian_address,photo_data_url,reg_no,symbol_no`;

interface RowDb {
  id: string;
  student_code: string;
  full_name: string;
  roll_no: string | null;
  address: string;
  phone: string;
  guardian_name: string;
  guardian_phone: string;
  login_requested: boolean;
  user_id: string | null;
  is_active: boolean;
  reg_date_bs?: string | null;
  emis_code?: string | null;
  reg_no?: string | null;
  symbol_no?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  last_name?: string | null;
  name_ne?: string | null;
  ethnicity?: string | null;
  nationality?: string | null;
  gender?: string | null;
  dob_bs?: string | null;
  dob_ad?: string | null;
  blood_group?: string | null;
  house_phone?: string | null;
  email?: string | null;
  perm_province?: string | null;
  perm_district?: string | null;
  perm_palika?: string | null;
  perm_ward?: string | null;
  temp_province?: string | null;
  temp_district?: string | null;
  temp_palika?: string | null;
  temp_ward?: string | null;
  temp_address?: string | null;
  temp_same_as_perm?: boolean | null;
  father_name?: string | null;
  father_phone?: string | null;
  mother_name?: string | null;
  mother_phone?: string | null;
  local_guardian_name?: string | null;
  local_guardian_phone?: string | null;
  local_guardian_relation?: string | null;
  local_guardian_address?: string | null;
  photo_data_url?: string | null;
}

export interface ImportTarget { classId: string; sectionId: string | null }

export interface ImportChecked { row: ImportRow; error: string | null }

function composeFullName(d: StudentDraft): string {
  const parts = [d.firstName, d.middleName, d.lastName].map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : d.name.trim();
}

function buildBasePayload(d: StudentDraft) {
  const fullName = composeFullName(d);
  const gName = (d.localGuardianName || d.fatherName || d.motherName || d.guardianName).trim();
  const gPhone = (d.localGuardianPhone || d.fatherPhone || d.motherPhone || d.guardianPhone).trim();
  return {
    full_name: fullName,
    roll_no: d.roll.trim() || null,
    address: d.address.trim(),
    phone: d.phone.trim(),
    guardian_name: gName,
    guardian_phone: gPhone,
    login_requested: d.loginRequested,
  };
}

function buildExtPayload(d: StudentDraft) {
  return {
    ...buildBasePayload(d),
    reg_date_bs: d.regDateBs.trim() || null,
    emis_code: d.emisCode.trim() || null,
    first_name: d.firstName.trim() || null,
    middle_name: d.middleName.trim() || null,
    last_name: d.lastName.trim() || null,
    name_ne: d.nameNe.trim() || null,
    ethnicity: d.ethnicity.trim() || null,
    nationality: d.nationality.trim() || "Nepali",
    gender: d.gender.trim() || null,
    dob_bs: d.dobBs.trim() || null,
    dob_ad: d.dobAd.trim() || null,
    blood_group: d.bloodGroup.trim() || null,
    house_phone: d.housePhone.trim() || null,
    email: d.email.trim() || null,
    perm_province: d.permProvince.trim() || null,
    perm_district: d.permDistrict.trim() || null,
    perm_palika: d.permPalika.trim() || null,
    perm_ward: d.permWard.trim() || null,
    temp_same_as_perm: d.tempSameAsPerm,
    temp_province: d.tempSameAsPerm ? d.permProvince.trim() || null : d.tempProvince.trim() || null,
    temp_district: d.tempSameAsPerm ? d.permDistrict.trim() || null : d.tempDistrict.trim() || null,
    temp_palika: d.tempSameAsPerm ? d.permPalika.trim() || null : d.tempPalika.trim() || null,
    temp_ward: d.tempSameAsPerm ? d.permWard.trim() || null : d.tempWard.trim() || null,
    temp_address: d.tempSameAsPerm ? d.address.trim() || null : d.tempAddress.trim() || null,
    father_name: d.fatherName.trim() || null,
    father_phone: d.fatherPhone.trim() || null,
    mother_name: d.motherName.trim() || null,
    mother_phone: d.motherPhone.trim() || null,
    local_guardian_name: d.localGuardianName.trim() || null,
    local_guardian_phone: d.localGuardianPhone.trim() || null,
    local_guardian_relation: d.localGuardianRelation.trim() || null,
    local_guardian_address: d.localGuardianAddress.trim() || null,
    photo_data_url: d.photoDataUrl || null,
  };
}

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

      const extRes = await supabase
        .from("students")
        .select(EXT_COLS)
        .eq("org_id", orgId)
        .order("student_code");
      let db: RowDb[] = [];
      if (extRes.error) {
        // Fallback cleanly if v40 migration is not yet run in Supabase
        const baseRes = await supabase
          .from("students")
          .select(BASE_COLS)
          .eq("org_id", orgId)
          .order("student_code");
        if (baseRes.error) throw new Error(baseRes.error.message);
        db = asRows<RowDb>(baseRes.data);
      } else {
        db = asRows<RowDb>(extRes.data);
      }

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
            id: r.id,
            code: r.student_code,
            name: r.full_name,
            roll: r.roll_no ?? "",
            address: r.address,
            phone: r.phone,
            guardianName: r.guardian_name,
            guardianPhone: r.guardian_phone,
            loginRequested: r.login_requested,
            hasLogin: !!r.user_id,
            active: r.is_active,
            classId: cls?.id ?? null,
            sectionId: l?.section_id ?? null,
            yearId: yId,
            classLabel: cls?.name ?? "",
            sectionLabel: sec?.name ?? "",
            yearLabel: yId ? (yearName.get(yId) ?? "") : "",
            isSqcRep: l?.is_sqc_rep ?? false,
            regDateBs: r.reg_date_bs ?? "",
            emisCode: r.emis_code ?? "",
            regNo: r.reg_no ?? "",
            symbolNo: r.symbol_no ?? "",
            firstName: r.first_name ?? "",
            middleName: r.middle_name ?? "",
            lastName: r.last_name ?? "",
            nameNe: r.name_ne ?? "",
            ethnicity: r.ethnicity ?? "",
            nationality: r.nationality ?? "Nepali",
            gender: r.gender ?? "",
            dobBs: r.dob_bs ?? "",
            dobAd: r.dob_ad ?? "",
            bloodGroup: r.blood_group ?? "",
            housePhone: r.house_phone ?? "",
            email: r.email ?? "",
            permProvince: r.perm_province ?? "",
            permDistrict: r.perm_district ?? "",
            permPalika: r.perm_palika ?? "",
            permWard: r.perm_ward ?? "",
            tempProvince: r.temp_province ?? "",
            tempDistrict: r.temp_district ?? "",
            tempPalika: r.temp_palika ?? "",
            tempWard: r.temp_ward ?? "",
            tempAddress: r.temp_address ?? "",
            tempSameAsPerm: !!r.temp_same_as_perm,
            fatherName: r.father_name ?? "",
            fatherPhone: r.father_phone ?? "",
            motherName: r.mother_name ?? "",
            motherPhone: r.mother_phone ?? "",
            localGuardianName: r.local_guardian_name ?? "",
            localGuardianPhone: r.local_guardian_phone ?? "",
            localGuardianRelation: r.local_guardian_relation ?? "",
            localGuardianAddress: r.local_guardian_address ?? "",
            photoDataUrl: r.photo_data_url ?? "",
          };
        }),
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
    const fullName = composeFullName(d);
    if (!fullName) return "name";
    const code = d.studentCode.trim() || (await nextCodeForClass(d.classId));

    const insExt = await supabase
      .from("students")
      .insert({ org_id: orgId, student_code: code, ...buildExtPayload(d) })
      .select("id")
      .single();

    let sid = "";
    if (insExt.error) {
      const insBase = await supabase
        .from("students")
        .insert({ org_id: orgId, student_code: code, ...buildBasePayload(d) })
        .select("id")
        .single();
      if (insBase.error) return insBase.error.message;
      sid = (insBase.data as { id: string }).id;
    } else {
      sid = (insExt.data as { id: string }).id;
    }

    let targetSectionId = d.sectionId;
    if (!targetSectionId && d.classId) {
      const secs = sections.filter((s) => s.class_id === d.classId);
      if (secs.length === 1) targetSectionId = secs[0].id;
    }
    if (targetSectionId) {
      const link = await supabase.from("section_students").insert({ section_id: targetSectionId, student_id: sid });
      if (link.error) return link.error.message;
    }
    if (d.optionalSubjectIds && d.optionalSubjectIds.length > 0) {
      const optRows = d.optionalSubjectIds.map((csId) => ({
        org_id: orgId,
        student_id: sid,
        class_subject_id: csId,
        academic_year_id: activeYearId,
        is_major: true,
      }));
      await supabase.from("student_subjects").upsert(optRows, { onConflict: "student_id,class_subject_id" });
    }
    if (d.loginRequested) {
      const lErr = await provisionLoginById(sid, code, fullName, d.phone.trim());
      if (lErr) {
        await refresh();
        return `Student ${code} saved, but login creation failed: ${lErr}`;
      }
    }
    await refresh();
    return null;
  };

  const saveEdit = async (id: string, d: StudentDraft, okMsg: string): Promise<boolean> => {
    const fullName = composeFullName(d);
    const ok = await writeOp(async () => {
      const updExt = await supabase.from("students").update(buildExtPayload(d)).eq("id", id);
      if (updExt.error) {
        const updBase = await supabase.from("students").update(buildBasePayload(d)).eq("id", id);
        if (updBase.error) return updBase;
      }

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
        const lErr = await provisionLoginById(id, existing.code, fullName, d.phone.trim());
        if (lErr) return { error: { message: lErr } };
      }
      return { error: null };
    }, okMsg);
    if (ok) await refresh();
    return ok;
  };

  const patch = async (id: string, values: Record<string, unknown>, okMsg: string) => {
    await writeOp(() => supabase.from("students").update(values).eq("id", id), okMsg);
    await refresh();
  };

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

  const normKey = (v: string) => v.replace(/\s+/g, " ").trim().toLowerCase();

  const prepareImport = async (file: File, target?: ImportTarget): Promise<ImportChecked[]> => {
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
      const cls = target?.classId
        ? activeClasses.find((c) => c.id === target.classId)
        : activeClasses.find((c) => normKey(c.name) === normKey(row.className));
      if (!row.name) error = "name";
      else if (!cls) error = `class:${row.className || "—"}`;
      else {
        const secs = activeSections.filter((s) => s.class_id === cls.id);
        const sec = target?.sectionId
          ? secs.find((s) => s.id === target.sectionId)
          : secs.length === 1
            ? secs[0]
            : row.sectionName
              ? secs.find((s) => normKey(s.name) === normKey(row.sectionName))
              : undefined;
        // यदि कक्षामा ० सेक्सन छ भने छनोट अनिवार्य छैन (import हुँदा स्वतः "A" बन्छ)
        if (secs.length > 1 && !sec) error = "section";
        else if (sec && row.rollNo) {
          const key = `${sec.id}|${row.rollNo}`;
          if (existing.get(sec.id)?.has(row.rollNo) || seen.has(key)) error = "roll";
          seen.add(key);
        }
      }
      return { row, error };
    });
  };

  const runImport = async (valid: ImportChecked[], target?: ImportTarget): Promise<number> => {
    if (!orgId) return 0;
    const { data } = await supabase.from("students").select("student_code").eq("org_id", orgId);
    let n = asRows<{ student_code: string }>(data).reduce((m, r) => Math.max(m, Number(r.student_code.replace(/\D/g, "")) || 0), 0);
    const codes = valid.map(() => {
      n += 1;
      return `ST${String(n).padStart(5, "0")}`;
    });
    const toInsertExt = valid.map(({ row }, i) => ({
      org_id: orgId,
      student_code: codes[i],
      full_name: row.name,
      reg_no: row.codeNumber || null,
      first_name: row.firstName || null,
      middle_name: row.middleName || null,
      last_name: row.lastName || null,
      name_ne: row.nameNe || null,
      reg_date_bs: row.regDateBs || null,
      emis_code: row.emisCode || null,
      gender: row.gender || null,
      dob_bs: row.dobBs || null,
      dob_ad: row.dobAd || null,
      blood_group: row.bloodGroup || null,
      ethnicity: row.ethnicity || null,
      nationality: row.nationality || "Nepali",
      roll_no: row.rollNo || null,
      address: row.address,
      phone: row.phone,
      house_phone: row.housePhone || null,
      email: row.email || null,
      father_name: row.fatherName || null,
      father_phone: row.fatherPhone || null,
      mother_name: row.motherName || null,
      mother_phone: row.motherPhone || null,
      local_guardian_name: row.localGuardianName || null,
      local_guardian_phone: row.localGuardianPhone || null,
      local_guardian_relation: row.localGuardianRelation || null,
      local_guardian_address: row.localGuardianAddress || null,
      guardian_name: row.guardianName,
      guardian_phone: row.guardianPhone,
      login_requested: row.loginRequested,
    }));
    const toInsertBase = valid.map(({ row }, i) => ({
      org_id: orgId,
      student_code: codes[i],
      full_name: row.name,
      roll_no: row.rollNo || null,
      address: row.address,
      phone: row.phone,
      guardian_name: row.guardianName,
      guardian_phone: row.guardianPhone,
      login_requested: row.loginRequested,
    }));
    let ins = await supabase.from("students").insert(toInsertExt).select("id,student_code");
    if (ins.error) {
      ins = await supabase.from("students").insert(toInsertBase).select("id,student_code");
    }
    if (ins.error) throw new Error(ins.error.message);
    const toInsert = toInsertBase;
    const byCode = new Map(asRows<{ id: string; student_code: string }>(ins.data).map((x) => [x.student_code, x.id]));

    // सेक्सन नभएको कक्षाका लागि स्वतः "A" सेक्सन बनाउने (एक पटक मात्र)
    const defaultSectionByClass = new Map<string, string>();
    const links: { section_id: string; student_id: string }[] = [];
    for (let i = 0; i < valid.length; i++) {
      const row = valid[i].row;
      const cls = target?.classId
        ? activeClasses.find((c) => c.id === target.classId)!
        : activeClasses.find((c) => normKey(c.name) === normKey(row.className))!;
      const secs = activeSections.filter((s) => s.class_id === cls.id);
      let sectionId = target?.sectionId
        ? secs.find((s) => s.id === target.sectionId)?.id
        : secs.length === 1
          ? secs[0].id
          : row.sectionName
            ? secs.find((s) => normKey(s.name) === normKey(row.sectionName))?.id
            : secs[0]?.id;
      if (!sectionId) {
        let cached = defaultSectionByClass.get(cls.id);
        if (!cached) {
          const created = await supabase
            .from("sections")
            .insert({ org_id: orgId, class_id: cls.id, name: "A" })
            .select("id")
            .single();
          if (created.error || !created.data) throw new Error(created.error?.message || "Could not create default section");
          cached = (created.data as { id: string }).id;
          defaultSectionByClass.set(cls.id, cached);
        }
        sectionId = cached;
      }
      links.push({ section_id: sectionId, student_id: byCode.get(toInsert[i].student_code)! });
    }

    const link = await supabase.from("section_students").insert(links);
    if (link.error) throw new Error(link.error.message);
    await refresh();
    return valid.length;
  };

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

    const upd = await supabase.from("students").update({ user_id: res.user_id, login_requested: false }).eq("id", s.id);
    if (upd.error) return { ok: false, error: upd.error.message };

    await refresh();
    return { ok: true, password: STUDENT_DEFAULT_PASSWORD };
  };

  return {
    loading,
    error,
    years,
    activeYearId,
    classes,
    sections,
    activeClasses,
    activeSections,
    rows,
    reload: refresh,
    addStudent,
    saveEdit,
    patch,
    toggleSqc,
    removeStudent,
    createStudentLogin,
    prepareImport,
    runImport,
  };
}
