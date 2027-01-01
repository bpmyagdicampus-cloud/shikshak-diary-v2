import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import {
  useDepartments,
  usePrograms,
  useClasses,
  useSections,
  useSubjects,
  useTeachers,
  type ListState,
  type DepartmentRow,
  type ProgramRow,
  type ClassRow,
  type SectionRow,
  type SubjectRow,
  type TeacherRow,
} from "./useCampusData";

/** Form को मान (सबै string/number; अनिर्णीत भए खाली) */
export interface SetupHierarchyValues {
  departmentId: string;
  programId: string;
  classId: string;
  sectionId: string;
  /** मौजुदा विषय छनोट गर्दा */
  subjectId: string;
  /** नयाँ विषयको अंग्रेजी नाम (मुख्य / डिफल्ट) */
  newSubjectNameEn: string;
  /** नयाँ विषयको नेपाली नाम (वैकल्पिक) */
  newSubjectNameNe: string;
  newSubjectCode: string;
  /** पूर्णाङ्क (वैकल्पिक — पछि नतिजा खण्डमा प्रयोग हुने) */
  theoryFullMarks: string;
  practicalFullMarks: string;
  teacherId: string;
  totalLh: number;
}

export interface SetupHierarchyResult {
  orgId: string | null;
  academicYearId: string | null;
  values: SetupHierarchyValues;
  setDepartment: (id: string) => void;
  setProgram: (id: string) => void;
  setClass: (id: string) => void;
  setSection: (id: string) => void;
  setSubject: (id: string) => void;
  setField: <
    K extends
      | "newSubjectNameEn"
      | "newSubjectNameNe"
      | "newSubjectCode"
      | "theoryFullMarks"
      | "practicalFullMarks"
      | "teacherId"
      | "totalLh"
  >(
    key: K,
    value: SetupHierarchyValues[K]
  ) => void;
  resetForm: () => void;
  hydrateValues: (v: SetupHierarchyValues) => void;
  departments: ListState<DepartmentRow>;
  programs: ListState<ProgramRow>;
  classes: ListState<ClassRow>;
  sections: ListState<SectionRow>;
  subjects: ListState<SubjectRow>;
  teachers: ListState<TeacherRow>;
  submitting: boolean;
  submit: () => Promise<boolean>;
}

export const EMPTY_SETUP_VALUES: SetupHierarchyValues = {
  departmentId: "",
  programId: "",
  classId: "",
  sectionId: "",
  subjectId: "",
  newSubjectNameEn: "",
  newSubjectNameNe: "",
  newSubjectCode: "",
  theoryFullMarks: "",
  practicalFullMarks: "",
  teacherId: "",
  totalLh: 0,
};

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

/** सक्रिय क्याम्पसको सक्रिय शैक्षिक वर्ष */
function useActiveAcademicYear(orgId: string | null): string | null {
  const [yearId, setYearId] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId) {
      setYearId(null);
      return;
    }
    let cancelled = false;
    supabase
      .from("academic_years")
      .select("id")
      .eq("org_id", orgId)
      .eq("is_active", true)
      .is("archived_at", null)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          toast.error(error.message);
          setYearId(null);
          return;
        }
        setYearId((data as { id: string } | null)?.id ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return yearId;
}

/**
 * Setup form को सम्पूर्ण logic: dependent dropdowns, loading/empty states, र submit।
 */
export function useSetupHierarchy(): SetupHierarchyResult {
  const { tx } = useT();
  const { can, activeMemberships } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const academicYearId = useActiveAcademicYear(orgId);
  const [values, setValues] = useState<SetupHierarchyValues>(EMPTY_SETUP_VALUES);
  const [submitting, setSubmitting] = useState(false);

  const myDeptIds = useMemo(
    () =>
      activeMemberships
        .filter((m) => m.role === "department_head" && m.department_id)
        .map((m) => m.department_id as string),
    [activeMemberships]
  );

  const rawDepartments = useDepartments(orgId);
  const departments: ListState<DepartmentRow> = useMemo(() => {
    if (can.campusAdmin || !can.deptHead) return rawDepartments;
    return {
      ...rawDepartments,
      items: rawDepartments.items.filter((d) => myDeptIds.includes(d.id)),
    };
  }, [rawDepartments, can.campusAdmin, can.deptHead, myDeptIds]);

  useEffect(() => {
    if (
      !can.campusAdmin &&
      can.deptHead &&
      !values.departmentId &&
      departments.status === "ready" &&
      departments.items.length === 1
    ) {
      setValues((v) => ({ ...v, departmentId: departments.items[0].id }));
    }
  }, [can.campusAdmin, can.deptHead, values.departmentId, departments.status, departments.items]);
  const rawPrograms = usePrograms(values.departmentId || null, orgId);
  const programs: ListState<ProgramRow> = useMemo(() => {
    if (can.campusAdmin || !can.deptHead) return rawPrograms;
    return {
      ...rawPrograms,
      items: rawPrograms.items.filter((p) => myDeptIds.includes(p.department_id)),
    };
  }, [rawPrograms, can.campusAdmin, can.deptHead, myDeptIds]);

  const rawClasses = useClasses(
    values.programId || null,
    academicYearId,
    orgId,
    values.departmentId || null
  );
  const classes: ListState<ClassRow> = useMemo(() => {
    if (can.campusAdmin || !can.deptHead) return rawClasses;
    return {
      ...rawClasses,
      items: rawClasses.items.filter((c) => !c.department_id || myDeptIds.includes(c.department_id)),
    };
  }, [rawClasses, can.campusAdmin, can.deptHead, myDeptIds]);
  const sections = useSections(values.classId || null);

  const selectedClassName = useMemo(
    () => classes.items.find((c) => c.id === values.classId)?.name ?? null,
    [classes.items, values.classId]
  );

  // छानिएको विभाग, कार्यक्रम र कक्षा भित्रका मात्र मौजुदा विषय
  const subjects = useSubjects(
    values.departmentId || null,
    values.programId || null,
    values.classId || null,
    selectedClassName
  );
  const teachers = useTeachers(orgId, values.departmentId || null);

  const setDepartment = useCallback((id: string) => {
    setValues((v) => ({ ...v, departmentId: id, programId: "", classId: "", sectionId: "", subjectId: "", teacherId: "" }));
  }, []);
  const setProgram = useCallback((id: string) => {
    const picked = programs.items.find((p) => p.id === id);
    setValues((v) => ({
      ...v,
      departmentId: picked?.department_id || v.departmentId,
      programId: id,
      classId: "",
      sectionId: "",
      subjectId: "",
    }));
  }, [programs.items]);
  const setClass = useCallback((id: string) => {
    const picked = classes.items.find((c) => c.id === id);
    setValues((v) => ({
      ...v,
      departmentId: picked?.department_id || v.departmentId,
      programId: picked?.program_id || v.programId,
      classId: id,
      sectionId: "",
      subjectId: "",
    }));
  }, [classes.items]);
  const setSection = useCallback((id: string) => {
    setValues((v) => ({ ...v, sectionId: id }));
  }, []);
  const setSubject = useCallback((id: string) => {
    const picked = subjects.items.find((s) => s.id === id);
    setValues((v) => ({
      ...v,
      subjectId: id,
      newSubjectNameEn: "",
      newSubjectNameNe: "",
      newSubjectCode: "",
      theoryFullMarks: picked?.theory_full_marks != null ? String(picked.theory_full_marks) : v.theoryFullMarks,
      practicalFullMarks: picked?.practical_full_marks != null ? String(picked.practical_full_marks) : v.practicalFullMarks,
    }));
  }, [subjects.items]);

  const setField = useCallback(
    <
      K extends
        | "newSubjectNameEn"
        | "newSubjectNameNe"
        | "newSubjectCode"
        | "theoryFullMarks"
        | "practicalFullMarks"
        | "teacherId"
        | "totalLh"
    >(
      key: K,
      value: SetupHierarchyValues[K]
    ) => {
      setValues((v) => ({ ...v, [key]: value }));
    },
    []
  );

  const resetForm = useCallback(() => {
    setValues(EMPTY_SETUP_VALUES);
  }, []);

  const hydrateValues = useCallback((v: SetupHierarchyValues) => {
    setValues(v);
  }, []);

  /** Validation + DB writes (नयाँ विषय बनाउने → class_subjects मा जोड्ने) */
  const submit = useCallback(async (): Promise<boolean> => {
    if (!orgId) {
      toast.error(tx("क्याम्पस छनोट गर्नुहोस्", "Select a campus"));
      return false;
    }
    if (!values.departmentId || !values.classId) {
      toast.error(tx("विभाग र कक्षा छनोट गर्नुहोस्", "Select department and class"));
      return false;
    }
    const enName = values.newSubjectNameEn.trim();
    const neName = values.newSubjectNameNe.trim();
    const creatingNew = enName.length > 0 || neName.length > 0;
    if (!creatingNew && !values.subjectId) {
      toast.error(tx("विषय छनोट गर्नुहोस् वा नयाँ नाम लेख्नुहोस्", "Select or enter a subject"));
      return false;
    }
    if (values.totalLh < 0 || !Number.isFinite(values.totalLh)) {
      toast.error(tx("कुल LH सही हुनुपर्छ", "Total LH must be a valid number"));
      return false;
    }

    const theoryFm = parseOptionalNumber(values.theoryFullMarks);
    const practicalFm = parseOptionalNumber(values.practicalFullMarks);

    setSubmitting(true);
    try {
      let subjectId = values.subjectId;

      if (creatingNew) {
        // अंग्रेजी नाम डिफल्ट; नेपाली नाम वैकल्पिक
        const primaryName = neName || enName;
        const englishName = enName || null;
        const codeTrim = values.newSubjectCode.trim();
        const primaryNorm = primaryName.trim().toLowerCase();
        const enNorm = enName.toLowerCase();
        const codeNorm = codeTrim.toLowerCase();

        // एउटै विभागमा नाम र कोड दुवै मिल्ने सक्रिय विषय पहिले नै छ कि जाँच गर्ने
        const existingRes = await supabase
          .from("subjects")
          .select("id,name,name_en,code")
          .eq("department_id", values.departmentId)
          .is("archived_at", null);
        let matchedExistingId: string | null = null;
        if (!existingRes.error && existingRes.data) {
          const existingList = (existingRes.data as unknown) as { id: string; name: string; name_en: string | null; code: string | null }[];
          const matched = existingList.find((sub) => {
            const sName = (sub.name ?? "").trim().toLowerCase();
            const sEn = (sub.name_en ?? "").trim().toLowerCase();
            const sCode = (sub.code ?? "").trim().toLowerCase();
            const nameMatches = sName === primaryNorm || (enNorm !== "" && (sEn === enNorm || sName === enNorm));
            return nameMatches && sCode === codeNorm;
          });
          if (matched) matchedExistingId = matched.id;
        }

        if (matchedExistingId) {
          // यदि यो विषय यही कक्षामा पहिले नै जोडिएको छ भने duplicate इरर देखाएर रोक्ने
          const linkedSameClass = await supabase
            .from("class_subjects")
            .select("id")
            .eq("class_id", values.classId)
            .eq("subject_id", matchedExistingId)
            .is("archived_at", null)
            .maybeSingle();
          if (!linkedSameClass.error && linkedSameClass.data) {
            toast.error(tx("यो विषय (नाम र कोड) यस कक्षामा पहिले नै छ।", "This subject (name and code) already exists in this class."));
            return false;
          }
          // यदि subjects तालिकामा पहिले नै छ तर यो कक्षामा जोडिएको छैन भने यही विषयलाई यस कक्षामा जोड्ने
          subjectId = matchedExistingId;
        } else {
          const baseSub = {
            org_id: orgId,
            department_id: values.departmentId,
            name: primaryName,
            name_en: englishName,
            code: codeTrim || null,
          };
          const extSub = {
            ...baseSub,
            program_id: values.programId || null,
            class_id: values.classId || null,
            theory_full_marks: theoryFm,
            practical_full_marks: practicalFm,
          };

          let ins = await supabase.from("subjects").insert(extSub).select("id").single();
          if (ins.error && /column .* does not exist/i.test(ins.error.message)) {
            ins = await supabase.from("subjects").insert(baseSub).select("id").single();
          }
          if (ins.error) {
            if (ins.error.code === "23505" || /duplicate key|unique constraint/i.test(ins.error.message)) {
              toast.error(tx("यो विषय (नाम र कोड) पहिले नै छ। कृपया फरक नाम वा कोड लेख्नुहोस्।", "This subject (name and code) already exists. Please use a different name or code."));
              return false;
            }
            throw new Error(ins.error.message);
          }
          subjectId = (ins.data as { id: string }).id;
        }
      }

      const existingLinkRes = await supabase
        .from("class_subjects")
        .select("id")
        .eq("class_id", values.classId)
        .eq("subject_id", subjectId)
        .is("archived_at", null)
        .maybeSingle();
      if (!existingLinkRes.error && existingLinkRes.data) {
        toast.error(tx("यो विषय यस कक्षामा पहिले नै जोडिएको छ।", "This subject is already assigned to this class."));
        return false;
      }

      const baseLink = {
        org_id: orgId,
        class_id: values.classId,
        subject_id: subjectId,
        teacher_user_id: values.teacherId || null,
        total_lh: values.totalLh,
      };
      const extLink = {
        ...baseLink,
        theory_full_marks: theoryFm,
        practical_full_marks: practicalFm,
      };

      let linkRes = await supabase.from("class_subjects").insert(extLink);
      if (linkRes.error && /column .* does not exist/i.test(linkRes.error.message)) {
        linkRes = await supabase.from("class_subjects").insert(baseLink);
      }
      if (linkRes.error) throw new Error(linkRes.error.message);

      toast.success(tx("विषय सफलतापूर्वक थपियो", "Subject added"));
      setValues((v) => ({
        ...v,
        subjectId: "",
        newSubjectNameEn: "",
        newSubjectNameNe: "",
        newSubjectCode: "",
        theoryFullMarks: "",
        practicalFullMarks: "",
        teacherId: "",
        totalLh: 0,
      }));
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      toast.error(message);
      return false;
    } finally {
      setSubmitting(false);
    }
  }, [orgId, values, tx]);

  return {
    orgId,
    academicYearId,
    values,
    setDepartment,
    setProgram,
    setClass,
    setSection,
    setSubject,
    setField,
    resetForm,
    hydrateValues,
    departments,
    programs,
    classes,
    sections,
    subjects,
    teachers,
    submitting,
    submit,
  };
}
