import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Hash, Save, Search, Wand2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import type { ClassLite, SectionLite, StudentRow, YearLite } from "./studentTypes";

interface Props {
  mode: "roll" | "reg";
  years: YearLite[];
  classes: ClassLite[];
  sections: SectionLite[];
  students: StudentRow[];
  canEdit: boolean;
  onReload: () => Promise<void>;
}

/**
 * Bulk Assign panel (v44) under `Assign to Students ▸`:
 * - mode="roll": Assign Section & Roll Number in bulk with optional Auto-fill 1..N
 * - mode="reg":  Assign Registration Number & Symbol Number in bulk
 */
export default function StudentBulkAssignPanel({
  mode,
  years,
  classes,
  sections,
  students,
  canEdit,
  onReload,
}: Props) {
  const { tx } = useT();
  const activeYearId = years.find((y) => y.is_active)?.id ?? years[0]?.id ?? "";

  const [yearId, setYearId] = useState(activeYearId);
  const [classId, setClassId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);

  const [rollDrafts, setRollDrafts] = useState<Record<string, string>>({});
  const [secDrafts, setSecDrafts] = useState<Record<string, string>>({});
  const [regDrafts, setRegDrafts] = useState<Record<string, string>>({});
  const [symDrafts, setSymDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!yearId && activeYearId) setYearId(activeYearId);
  }, [yearId, activeYearId]);

  const yearClasses = useMemo(
    () => classes.filter((c) => !yearId || c.academic_year_id === yearId),
    [classes, yearId],
  );
  const classSections = useMemo(
    () => sections.filter((s) => s.class_id === classId),
    [sections, classId],
  );

  useEffect(() => {
    if (classId && yearClasses.some((c) => c.id === classId)) return;
    setClassId(yearClasses[0]?.id ?? "");
    setSectionId("");
  }, [yearClasses, classId]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => s.active && s.classId === classId && (!sectionId || s.sectionId === sectionId))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q))
      .sort((a, b) => (Number(a.roll) || 9999) - (Number(b.roll) || 9999) || a.name.localeCompare(b.name));
  }, [students, classId, sectionId, search]);

  const autoFillRolls = () => {
    const next: Record<string, string> = { ...rollDrafts };
    rows.forEach((st, idx) => {
      next[st.id] = String(idx + 1);
    });
    setRollDrafts(next);
    toast.info(tx(`${rows.length} विद्यार्थीको रोल नं १–${rows.length} भरियो।`, `Auto-filled roll numbers 1–${rows.length}.`));
  };

  const saveAll = async () => {
    if (rows.length === 0) return;
    setBusy(true);
    try {
      let updated = 0;
      if (mode === "roll") {
        for (const st of rows) {
          const newRoll = (rollDrafts[st.id] ?? st.roll).trim();
          const newSec = secDrafts[st.id] ?? (st.sectionId ?? "");
          const rollChanged = newRoll !== st.roll;
          const secChanged = newSec && newSec !== (st.sectionId ?? "");
          if (!rollChanged && !secChanged) continue;

          if (rollChanged) {
            const res = await supabase.from("students").update({ roll_no: newRoll || null }).eq("id", st.id);
            if (res.error) throw new Error(res.error.message);
          }
          if (secChanged) {
            if (st.sectionId) {
              await supabase.from("section_students").delete().eq("student_id", st.id).eq("section_id", st.sectionId);
            }
            const ins = await supabase.from("section_students").upsert({ section_id: newSec, student_id: st.id }, { onConflict: "section_id,student_id" });
            if (ins.error) throw new Error(ins.error.message);
          }
          updated += 1;
        }
        toast.success(tx(`${updated} विद्यार्थीको सेक्सन/रोल नं सेभ भयो।`, `Saved section/roll number for ${updated} student(s).`));
      } else {
        for (const st of rows) {
          const newReg = (regDrafts[st.id] ?? (st.regNo ?? "")).trim();
          const newSym = (symDrafts[st.id] ?? (st.symbolNo ?? "")).trim();
          if (newReg === (st.regNo ?? "") && newSym === (st.symbolNo ?? "")) continue;
          const res = await supabase
            .from("students")
            .update({ reg_no: newReg || null, symbol_no: newSym || null })
            .eq("id", st.id);
          if (res.error) throw new Error(res.error.message);
          updated += 1;
        }
        toast.success(tx(`${updated} विद्यार्थीको रजिस्ट्रेसन/सिम्बोल नं सेभ भयो।`, `Saved registration/symbol number for ${updated} student(s).`));
      }
      setRollDrafts({});
      setSecDrafts({});
      setRegDrafts({});
      setSymDrafts({});
      await onReload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="card grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शैक्षिक वर्ष", "Academic Year")}</label>
          <select className="field h-9 text-xs" value={yearId} onChange={(e) => setYearId(e.target.value)}>
            {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("कक्षा / कार्यक्रम", "Class / Program")}</label>
          <select className="field h-9 text-xs" value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(""); }}>
            {yearClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("सेक्सन", "Section")}</label>
          <select className="field h-9 text-xs" value={sectionId} onChange={(e) => setSectionId(e.target.value)}>
            <option value="">{tx("-- सबै सेक्सन --", "-- All Sections --")}</option>
            {classSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("खोज्नुहोस्", "Search")}</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input className="field h-9 pl-8 text-xs" placeholder={tx("नाम, कोड वा रोल...", "Name, code or roll...")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Hash className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>{tx(`${rows.length} विद्यार्थी भेटिए`, `${rows.length} student(s) found`)}</span>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {mode === "roll" && (
                <button type="button" onClick={autoFillRolls} disabled={rows.length === 0} className="btn-ghost btn-sm">
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("रोल १..N स्वतः भर्ने", "Auto-fill Roll (1..N)")}
                </button>
              )}
              <button type="button" onClick={() => void saveAll()} disabled={busy || rows.length === 0} className="btn btn-sm">
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? tx("सेभ हुँदैछ...", "Saving...") : tx("सबै सेभ गर्नुहोस्", "Save All")}
              </button>
            </div>
          )}
        </div>

        <div className="tbl-wrap max-h-[60vh] overflow-y-auto">
          <table className="tbl">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="w-10">#</th>
                <th>{tx("विद्यार्थीको नाम", "Full Name")}</th>
                <th>{tx("कोड", "Code")}</th>
                {mode === "roll" ? (
                  <>
                    <th className="w-40">{tx("सेक्सन", "Section")}</th>
                    <th className="w-36">{tx("रोल नं.", "Roll Number")}</th>
                  </>
                ) : (
                  <>
                    <th className="w-52">{tx("रजिस्ट्रेसन नं.", "Registration No.")}</th>
                    <th className="w-44">{tx("सिम्बोल नं.", "Symbol No.")}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    {tx("यो कक्षामा विद्यार्थी भेटिएन।", "No students found in this class.")}
                  </td>
                </tr>
              ) : (
                rows.map((st, idx) => (
                  <tr key={st.id}>
                    <td className="num text-slate-500">{idx + 1}</td>
                    <td className="font-semibold uppercase text-slate-900 dark:text-slate-100">{st.name}</td>
                    <td className="num text-slate-600">{st.code}</td>
                    {mode === "roll" ? (
                      <>
                        <td>
                          <select
                            className="field h-8 text-xs"
                            disabled={!canEdit}
                            value={secDrafts[st.id] ?? (st.sectionId ?? "")}
                            onChange={(e) => setSecDrafts((p) => ({ ...p, [st.id]: e.target.value }))}
                          >
                            <option value="">{tx("-- छान्नुहोस् --", "-- Select --")}</option>
                            {classSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                          </select>
                        </td>
                        <td>
                          <input
                            className="field h-8 text-xs num"
                            disabled={!canEdit}
                            placeholder={tx("रोल नं.", "Roll #")}
                            value={rollDrafts[st.id] ?? st.roll}
                            onChange={(e) => setRollDrafts((p) => ({ ...p, [st.id]: e.target.value }))}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <input
                            className="field h-8 text-xs"
                            disabled={!canEdit}
                            placeholder={tx("जस्तै: 7-2-0045-2023", "e.g. 7-2-0045-2023")}
                            value={regDrafts[st.id] ?? (st.regNo ?? "")}
                            onChange={(e) => setRegDrafts((p) => ({ ...p, [st.id]: e.target.value }))}
                          />
                        </td>
                        <td>
                          <input
                            className="field h-8 text-xs"
                            disabled={!canEdit}
                            placeholder={tx("सिम्बोल नं.", "Symbol #")}
                            value={symDrafts[st.id] ?? (st.symbolNo ?? "")}
                            onChange={(e) => setSymDrafts((p) => ({ ...p, [st.id]: e.target.value }))}
                          />
                        </td>
                      </>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
