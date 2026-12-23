import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { ArrowDown, GraduationCap, Home, ImagePlus, MapPin, Trash2, Upload, User, UserCheck, Users } from "lucide-react";
import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import FieldError from "../common/FieldError";
import { draftIsDirty, type ClassLite, type SectionLite, type StudentDraft, type YearLite } from "./studentTypes";

/** Professional ERP Add/Edit Student Form (v40 standard with fixed header/footer & close confirmation) */

interface Props {
  open: boolean;
  mode: "add" | "edit";
  draft: StudentDraft;
  onDraft: (d: StudentDraft) => void;
  years?: YearLite[];
  classes: ClassLite[];
  sections: SectionLite[];
  onOpenImport?: () => void;
  saving: boolean;
  errors?: Record<string, string>;
  onSave: () => Promise<boolean>;
  onClose: () => void;
}

const INPUT = "field h-9 text-sm";
const LABEL = "mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200";
const SUB_BOX = "space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 dark:border-slate-700 dark:bg-slate-800/40";
const SUB_HDR = "flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300";

function resizeImageToDataUrl(file: File, maxDim = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  });
}

export default function StudentFormModal({
  open,
  mode,
  draft,
  onDraft,
  years = [],
  classes,
  sections,
  onOpenImport,
  saving,
  onSave,
  onClose,
  errors = {},
}: Props) {
  const { tx, pick } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [optSubjects, setOptSubjects] = useState<{ id: string; label: string }[]>([]);

  useEffect(() => {
    if (!open || !orgId || !draft.classId) {
      setOptSubjects([]);
      return;
    }
    let alive = true;
    void (async () => {
      type RawCs = {
        id: string;
        is_optional?: boolean | null;
        subjects: { code: string | null; name: string; name_en: string | null; is_optional?: boolean | null } | { code: string | null; name: string; name_en: string | null; is_optional?: boolean | null }[] | null;
      };
      const res = await supabase
        .from("class_subjects")
        .select("id,is_optional,subjects(code,name,name_en,is_optional)")
        .eq("org_id", orgId)
        .eq("class_id", draft.classId)
        .is("archived_at", null);
      if (!alive || res.error) {
        if (alive) setOptSubjects([]);
        return;
      }
      const list = asRows<RawCs>(res.data)
        .map((r) => {
          const sub = Array.isArray(r.subjects) ? r.subjects[0] : r.subjects;
          const isOpt = Boolean(r.is_optional) || Boolean(sub?.is_optional);
          if (!isOpt) return null;
          const nm = sub ? pick(sub.name, sub.name_en) : "Subject";
          const code = (sub?.code ?? "").trim();
          return { id: r.id, label: code ? `${code} — ${nm}` : nm };
        })
        .filter((x): x is { id: string; label: string } => x !== null)
        .sort((a, b) => a.label.localeCompare(b.label));
      if (alive) setOptSubjects(list);
    })();
    return () => { alive = false; };
  }, [open, orgId, draft.classId, pick]);
  if (!open) return null;

  const activeYearId = years.find((y) => y.is_active)?.id ?? years[0]?.id ?? "";
  const [selectedYearId, setSelectedYearId] = useState(activeYearId);
  useEffect(() => {
    if (draft.classId) {
      const cls = classes.find((c) => c.id === draft.classId);
      if (cls?.academic_year_id) setSelectedYearId(cls.academic_year_id);
    } else if (!selectedYearId && activeYearId) {
      setSelectedYearId(activeYearId);
    }
  }, [draft.classId, classes, activeYearId, selectedYearId]);
  const yearClasses = classes.filter((c) => !selectedYearId || c.academic_year_id === selectedYearId);
  const secOpts = sections.filter((s) => s.class_id === draft.classId);

  const set = (patch: Partial<StudentDraft>) => {
    const next = { ...draft, ...patch };
    if ("firstName" in patch || "middleName" in patch || "lastName" in patch) {
      next.name = [next.firstName, next.middleName, next.lastName].map((x) => x.trim()).filter(Boolean).join(" ");
    }
    onDraft(next);
  };

  const onPhotoPick = async (file: File | null) => {
    if (!file) return;
    try {
      const url = await resizeImageToDataUrl(file);
      set({ photoDataUrl: url });
    } catch {
      /* ignore invalid file */
    }
  };

  const copyFather = () => {
    set({
      localGuardianName: draft.fatherName,
      localGuardianPhone: draft.fatherPhone,
      localGuardianRelation: tx("बुवा", "Father"),
      localGuardianAddress: draft.address || draft.localGuardianAddress,
    });
  };

  const copyMother = () => {
    set({
      localGuardianName: draft.motherName,
      localGuardianPhone: draft.motherPhone,
      localGuardianRelation: tx("आमा", "Mother"),
      localGuardianAddress: draft.address || draft.localGuardianAddress,
    });
  };

  const dirty = mode === "add" ? draftIsDirty(draft) : true;

  const formBody = (
    <div className="space-y-5">
      {/* STEP 1: ACADEMIC YEAR, CLASS & SECTION FIRST */}
      <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 sm:p-4 dark:border-indigo-900/60 dark:bg-indigo-950/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-200">
              {tx("१. शैक्षिक वर्ष, कक्षा र सेक्सन छान्नुहोस्", "1. Select Academic Year, Class & Section")}
            </h3>
          </div>
          {mode === "add" && onOpenImport && (
            <button type="button" onClick={onOpenImport} className="btn-ghost btn-sm h-7 px-2.5 text-[11px]">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("Excel बाट अपलोड", "Import from Excel")}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className={LABEL}>{tx("शैक्षिक वर्ष *", "Academic Year *")}</label>
            <select
              className={INPUT}
              value={selectedYearId}
              onChange={(e) => {
                setSelectedYearId(e.target.value);
                set({ classId: "", sectionId: "", optionalSubjectIds: [] });
              }}
            >
              {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL}>{tx("कक्षा / कार्यक्रम *", "Class / Program *")}</label>
            <select
              className={INPUT}
              value={draft.classId}
              onChange={(e) => set({ classId: e.target.value, sectionId: "", optionalSubjectIds: [] })}
            >
              <option value="">{tx("-- कक्षा छान्नुहोस् --", "-- Select Class --")}</option>
              {yearClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL}>{tx("सेक्सन (वैकल्पिक)", "Section (optional)")}</label>
            <select
              className={INPUT}
              value={draft.sectionId}
              disabled={!draft.classId}
              onChange={(e) => set({ sectionId: e.target.value })}
            >
              <option value="">{tx("-- सेक्सन छान्नुहोस् --", "-- Select Section --")}</option>
              {secOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL}>{tx("रोल नं.", "Roll No.")}</label>
            <input className={INPUT} placeholder={tx("जस्तै: 12", "e.g. 12")} value={draft.roll} onChange={(e) => set({ roll: e.target.value })} />
            <FieldError code={errors.roll} />
          </div>
        </div>
      </div>

      {/* SECTION 2: PERSONAL INFORMATION */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
          <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{tx("व्यक्तिगत विवरण", "Personal Information")}</h3>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[150px_1fr]">
          {/* Photo upload column */}
          <div className="flex flex-col items-center gap-2">
            <span className="w-full text-left text-xs font-semibold text-slate-700 lg:text-center dark:text-slate-200">
              {tx("विद्यार्थीको फोटो", "Student Photo")}
            </span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex h-32 w-full max-w-[150px] flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center text-slate-500 transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-600 dark:bg-slate-800/60"
            >
              {draft.photoDataUrl ? (
                <img src={draft.photoDataUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <>
                  <ImagePlus className="h-6 w-6 text-indigo-500" aria-hidden="true" />
                  <span className="px-2 text-[11px] font-medium leading-tight">{tx("फोटो छान्नुहोस्", "Click to upload image")}</span>
                </>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void onPhotoPick(e.target.files?.[0] ?? null)}
            />
            <span className="text-center text-[10px] leading-tight text-slate-400">{tx("JPG, PNG · स्वतः सानो बनाइन्छ", "JPG, PNG · Auto-resized")}</span>
            {draft.photoDataUrl && (
              <button
                type="button"
                onClick={() => set({ photoDataUrl: "" })}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                {tx("हटाउनुहोस्", "Remove")}
              </button>
            )}
          </div>

          {/* Personal Fields Grid */}
          <div className="space-y-3">
            {/* Row 1: Reg Date, EMIS, Student Code */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL}>{tx("दर्ता मिति (BS)", "Reg. Date (BS)")}</label>
                <input className={INPUT} placeholder="YYYY-MM-DD" value={draft.regDateBs} onChange={(e) => set({ regDateBs: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("EMIS कोड", "EMIS Code")}</label>
                <input className={INPUT} placeholder={tx("सरकारी EMIS कोड", "Govt. EMIS code")} value={draft.emisCode} onChange={(e) => set({ emisCode: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("विद्यार्थी कोड", "Student Code")}</label>
                <input
                  className={`${INPUT} ${mode === "add" ? "bg-slate-50" : ""}`}
                  placeholder={tx("खाली छोडे स्वतः बन्छ", "Auto-generated")}
                  value={draft.studentCode}
                  disabled={mode === "edit"}
                  onChange={(e) => set({ studentCode: e.target.value })}
                />
              </div>
            </div>

            {/* Row 2: First / Middle / Last Name */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL}>{tx("पहिलो नाम *", "First Name *")}</label>
                <input className={INPUT} placeholder={tx("पहिलो नाम", "First name")} value={draft.firstName} aria-invalid={!!errors.name} onChange={(e) => set({ firstName: e.target.value })} />
                <FieldError code={errors.name} />
              </div>
              <div>
                <label className={LABEL}>{tx("बीचको नाम", "Middle Name")}</label>
                <input className={INPUT} placeholder={tx("बीचको नाम", "Middle name")} value={draft.middleName} onChange={(e) => set({ middleName: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("थर *", "Last Name *")}</label>
                <input className={INPUT} placeholder={tx("थर", "Last name")} value={draft.lastName} onChange={(e) => set({ lastName: e.target.value })} />
              </div>
            </div>

            {/* Row 3: Name Nepali, Ethnicity, Nationality */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL}>{tx("नाम (नेपालीमा)", "Name (Nepali)")}</label>
                <input className={INPUT} placeholder={tx("नेपालीमा पूरा नाम", "Full name in Nepali")} value={draft.nameNe} onChange={(e) => set({ nameNe: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("जातजाति / समूह", "Ethnicity")}</label>
                <select className={INPUT} value={draft.ethnicity} onChange={(e) => set({ ethnicity: e.target.value })}>
                  <option value="">{tx("-- छान्नुहोस् --", "-- Select --")}</option>
                  <option value="Brahmin/Chhetri">{tx("ब्राह्मण / क्षेत्री", "Brahmin / Chhetri")}</option>
                  <option value="Janajati">{tx("जनजाति", "Janajati")}</option>
                  <option value="Dalit">{tx("दलित", "Dalit")}</option>
                  <option value="Madhesi">{tx("मधेसी", "Madhesi")}</option>
                  <option value="Muslim">{tx("मुस्लिम", "Muslim")}</option>
                  <option value="Other">{tx("अन्य", "Other")}</option>
                </select>
              </div>
              <div>
                <label className={LABEL}>{tx("राष्ट्रियता", "Nationality")}</label>
                <input className={INPUT} value={draft.nationality} onChange={(e) => set({ nationality: e.target.value })} />
              </div>
            </div>

            {/* Row 4: Gender, DOB BS, DOB AD, Blood Group */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={LABEL}>{tx("लिङ्ग", "Gender")}</label>
                <select className={INPUT} value={draft.gender} onChange={(e) => set({ gender: e.target.value })}>
                  <option value="">{tx("-- छान्नुहोस् --", "-- Select Gender --")}</option>
                  <option value="Male">{tx("पुरुष", "Male")}</option>
                  <option value="Female">{tx("महिला", "Female")}</option>
                  <option value="Other">{tx("अन्य", "Other")}</option>
                </select>
              </div>
              <div>
                <label className={LABEL}>{tx("जन्म मिति (BS)", "Date of Birth (BS)")}</label>
                <input className={INPUT} placeholder="YYYY-MM-DD" value={draft.dobBs} onChange={(e) => set({ dobBs: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("जन्म मिति (AD)", "Date of Birth (AD)")}</label>
                <input type="date" className={INPUT} value={draft.dobAd} onChange={(e) => set({ dobAd: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("रक्त समूह", "Blood Group")}</label>
                <select className={INPUT} value={draft.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })}>
                  <option value="">{tx("-- छान्नुहोस् --", "-- Select --")}</option>
                  {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map((bg) => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 5: Mobile, House Phone, Email (STUDENT ONLY) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL}>{tx("मोबाइल नम्बर", "Mobile Number")}</label>
                <input className={INPUT} inputMode="tel" placeholder="98xxxxxxxx" value={draft.phone} onChange={(e) => set({ phone: e.target.value })} />
                <FieldError code={errors.phone} />
              </div>
              <div>
                <label className={LABEL}>{tx("घरको सम्पर्क नं.", "House Contact No.")}</label>
                <input className={INPUT} inputMode="tel" placeholder={tx("ल्याण्डलाइन / घर नं.", "Landline / house no.")} value={draft.housePhone} onChange={(e) => set({ housePhone: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("विद्यार्थीको इमेल", "Email Address")}</label>
                <input type="email" className={INPUT} placeholder="student@example.com" value={draft.email} onChange={(e) => set({ email: e.target.value })} />
              </div>
            </div>



            {mode === "add" && draft.classId && optSubjects.length > 0 && (
              <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-200">
                  {tx("वैकल्पिक विषय छान्नुहोस् (Optional Subject)", "Select Optional Subject(s)")}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {optSubjects.map((sub) => {
                    const checked = (draft.optionalSubjectIds ?? []).includes(sub.id);
                    return (
                      <label key={sub.id} className="flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const cur = draft.optionalSubjectIds ?? [];
                            const next = checked ? cur.filter((x) => x !== sub.id) : [...cur, sub.id];
                            set({ optionalSubjectIds: next });
                          }}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{sub.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                checked={draft.loginRequested}
                onChange={(e) => set({ loginRequested: e.target.checked })}
              />
              {tx("लगइन खाता दिने (सेभ गरेपछि ID र student@1234 पासवर्ड सहित खाता बन्छ)", "Give login (creates account on Save with Student ID & student@1234)")}
            </label>
          </div>
        </div>
      </div>

      {/* SECTION 2: ADDRESSES */}
      <div className="space-y-3">
        <div className={SUB_BOX}>
          <div className={SUB_HDR}>
            <Home className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>{tx("स्थायी ठेगाना", "PERMANENT ADDRESS")}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className={LABEL}>{tx("प्रदेश", "Province")}</label>
              <input className={INPUT} placeholder={tx("जस्तै: गण्डकी", "e.g. Gandaki")} value={draft.permProvince} onChange={(e) => set({ permProvince: e.target.value })} />
            </div>
            <div>
              <label className={LABEL}>{tx("जिल्ला", "District")}</label>
              <input className={INPUT} placeholder={tx("जस्तै: म्याग्दी", "e.g. Myagdi")} value={draft.permDistrict} onChange={(e) => set({ permDistrict: e.target.value })} />
            </div>
            <div>
              <label className={LABEL}>{tx("पालिका", "Palika")}</label>
              <input className={INPUT} placeholder={tx("नगर / गाउँपालिका", "Municipality")} value={draft.permPalika} onChange={(e) => set({ permPalika: e.target.value })} />
            </div>
            <div>
              <label className={LABEL}>{tx("वडा नं.", "Ward No.")}</label>
              <input className={INPUT} placeholder={tx("वडा #", "Ward #")} value={draft.permWard} onChange={(e) => set({ permWard: e.target.value })} />
            </div>
          </div>
          <div>
            <label className={LABEL}>{tx("पूरा स्थायी ठेगाना / टोल", "Permanent Address")}</label>
            <input className={INPUT} placeholder={tx("जस्तै: बेनी-८, म्याग्दी", "e.g. Beni-8, Myagdi")} value={draft.address} onChange={(e) => set({ address: e.target.value })} />
          </div>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            checked={draft.tempSameAsPerm}
            onChange={(e) => set({ tempSameAsPerm: e.target.checked })}
          />
          {tx("अस्थायी ठेगाना स्थायी ठेगाना जस्तै हो", "Temporary address same as permanent")}
        </label>

        {!draft.tempSameAsPerm && (
          <div className={SUB_BOX}>
            <div className={SUB_HDR}>
              <MapPin className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>{tx("अस्थायी ठेगाना", "TEMPORARY ADDRESS")}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className={LABEL}>{tx("प्रदेश", "Province")}</label>
                <input className={INPUT} value={draft.tempProvince} onChange={(e) => set({ tempProvince: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("जिल्ला", "District")}</label>
                <input className={INPUT} value={draft.tempDistrict} onChange={(e) => set({ tempDistrict: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("पालिका", "Palika")}</label>
                <input className={INPUT} value={draft.tempPalika} onChange={(e) => set({ tempPalika: e.target.value })} />
              </div>
              <div>
                <label className={LABEL}>{tx("वडा नं.", "Ward No.")}</label>
                <input className={INPUT} value={draft.tempWard} onChange={(e) => set({ tempWard: e.target.value })} />
              </div>
            </div>
            <div>
              <label className={LABEL}>{tx("अस्थायी ठेगाना / टोल", "Temporary Address")}</label>
              <input className={INPUT} placeholder={tx("जस्तै: पोखरा-५, कास्की", "e.g. Pokhara-5, Kaski")} value={draft.tempAddress} onChange={(e) => set({ tempAddress: e.target.value })} />
            </div>
          </div>
        )}
      </div>

      {/* SECTION 3: GUARDIAN INFORMATION (NO PARENT/GUARDIAN EMAILS) */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
          <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{tx("अभिभावक विवरण", "Guardian Information")}</h3>
        </div>

        {/* Father's Info */}
        <div className={SUB_BOX}>
          <div className={SUB_HDR}>
            <User className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>{tx("बुवाको विवरण", "FATHER'S INFORMATION")}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL}>{tx("नाम", "Name")}</label>
              <input className={INPUT} placeholder={tx("बुवाको पूरा नाम", "Father's full name")} value={draft.fatherName} onChange={(e) => set({ fatherName: e.target.value })} />
            </div>
            <div>
              <label className={LABEL}>{tx("फोन नम्बर", "Phone Number")}</label>
              <input className={INPUT} inputMode="tel" placeholder={tx("मोबाइल नम्बर", "Mobile number")} value={draft.fatherPhone} onChange={(e) => set({ fatherPhone: e.target.value })} />
            </div>
          </div>
        </div>

        {/* Mother's Info */}
        <div className={SUB_BOX}>
          <div className={SUB_HDR}>
            <User className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>{tx("आमाको विवरण", "MOTHER'S INFORMATION")}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL}>{tx("नाम", "Name")}</label>
              <input className={INPUT} placeholder={tx("आमाको पूरा नाम", "Mother's full name")} value={draft.motherName} onChange={(e) => set({ motherName: e.target.value })} />
            </div>
            <div>
              <label className={LABEL}>{tx("फोन नम्बर", "Phone Number")}</label>
              <input className={INPUT} inputMode="tel" placeholder={tx("मोबाइल नम्बर", "Mobile number")} value={draft.motherPhone} onChange={(e) => set({ motherPhone: e.target.value })} />
            </div>
          </div>
        </div>

        {/* Local Guardian */}
        <div className={SUB_BOX}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className={SUB_HDR}>
              <UserCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>{tx("स्थानीय अभिभावक", "LOCAL GUARDIAN")}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={copyFather} className="btn-ghost btn-sm h-7 px-2.5 text-[11px]">
                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                {tx("बुवाको सार्ने", "Copy Father")}
              </button>
              <button type="button" onClick={copyMother} className="btn-ghost btn-sm h-7 px-2.5 text-[11px]">
                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                {tx("आमाको सार्ने", "Copy Mother")}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={LABEL}>{tx("नाम", "Name")}</label>
              <input className={INPUT} placeholder={tx("अभिभावकको पूरा नाम", "Guardian's full name")} value={draft.localGuardianName} onChange={(e) => set({ localGuardianName: e.target.value })} />
            </div>
            <div>
              <label className={LABEL}>{tx("फोन नम्बर", "Phone Number")}</label>
              <input className={INPUT} inputMode="tel" placeholder={tx("मोबाइल नम्बर", "Mobile number")} value={draft.localGuardianPhone} onChange={(e) => set({ localGuardianPhone: e.target.value })} />
              <FieldError code={errors.guardianPhone} />
            </div>
            <div>
              <label className={LABEL}>{tx("नाता", "Relation")}</label>
              <input className={INPUT} placeholder={tx("जस्तै: काका, मामा, फुपू", "e.g. Uncle, Aunt")} value={draft.localGuardianRelation} onChange={(e) => set({ localGuardianRelation: e.target.value })} />
            </div>
          </div>
          <div>
            <label className={LABEL}>{tx("स्थानीय अभिभावकको ठेगाना", "Local Guardian Address")}</label>
            <input className={INPUT} placeholder={tx("ठेगाना / टोल", "Address")} value={draft.localGuardianAddress} onChange={(e) => set({ localGuardianAddress: e.target.value })} />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <RecordModal
      open
      startInEdit
      title={mode === "add" ? tx("नयाँ विद्यार्थी", "Add Student") : tx("विद्यार्थी सम्पादन", "Edit Student")}
      breadcrumb={mode === "add" ? tx("विद्यार्थी › नयाँ विद्यार्थी", "Students › New Student") : tx("विद्यार्थी › सम्पादन", "Students › Edit")}
      onClose={onClose}
      onCancel={onClose}
      viewContent={<div />}
      editContent={formBody}
      onSave={onSave}
      saveLabel={mode === "add" ? tx("विद्यार्थी सेभ गर्नुहोस्", "Save Student") : tx("परिवर्तन सेभ गर्नुहोस्", "Save Changes")}
      cancelLabel={tx("रद्द गर्नुहोस्", "Cancel")}
      saving={saving}
      dirty={dirty}
    />
  );
}
