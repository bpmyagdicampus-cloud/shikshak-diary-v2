import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowUpCircle,
  CheckCircle2,
  DoorOpen,
  GraduationCap,
  ListFilter,
  LogOut,
  RefreshCw,
  Search,
  UserSearch,
  Users,
  Zap,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import type { ClassLite, SectionLite, StudentRow, YearLite } from "./studentTypes";

interface Props {
  years: YearLite[];
  classes: ClassLite[];
  sections: SectionLite[];
  students: StudentRow[];
  canEdit: boolean;
  onReload: () => Promise<void>;
}

type Outcome = "promote" | "repeat" | "pass_out" | "left_out" | "transfer_out";
type Mode = "class" | "single";

interface Decision {
  outcome: Outcome;
  reason: string;
}

const OUTCOMES: { key: Outcome; ne: string; en: string; cls: string; badgeCls: string; icon: typeof ArrowUpCircle }[] = [
  { key: "promote", ne: "Promote", en: "Promote", cls: "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100", badgeCls: "border-emerald-300 bg-emerald-50 text-emerald-700", icon: ArrowUpCircle },
  { key: "repeat", ne: "Repeat", en: "Repeat", cls: "border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100", badgeCls: "border-blue-300 bg-blue-50 text-blue-700", icon: RefreshCw },
  { key: "pass_out", ne: "Pass Out", en: "Pass Out", cls: "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100", badgeCls: "border-slate-300 bg-slate-100 text-slate-700", icon: GraduationCap },
  { key: "left_out", ne: "Left Out", en: "Left Out", cls: "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100", badgeCls: "border-rose-300 bg-rose-50 text-rose-700", icon: DoorOpen },
  { key: "transfer_out", ne: "Transfer Out", en: "Transfer Out", cls: "border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100", badgeCls: "border-violet-300 bg-violet-50 text-violet-700", icon: LogOut },
];

/**
 * Student Promotion (Batch or Individual) — v42 matching the ERP screenshot:
 * - Filter by Class OR Find Single Student
 * - Set all to: Promote / Repeat / Pass Out / Left Out / Transfer Out
 * - Per-student Outcome dropdown + optional Reason input
 * - Sticky bottom summary bar + Execute Promotion button
 */
export default function StudentUpgradePanel({ years, classes, sections, students, canEdit, onReload }: Props) {
  const { tx } = useT();
  const activeYearId = years.find((y) => y.is_active)?.id ?? years[0]?.id ?? "";

  const [mode, setMode] = useState<Mode>("class");
  const [fromYearId, setFromYearId] = useState(activeYearId);
  const [fromClassId, setFromClassId] = useState("");
  const [fromSectionId, setFromSectionId] = useState("");
  const [loaded, setLoaded] = useState(false);

  const [singleQuery, setSingleQuery] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});

  // Target class/section for students with outcome === "promote"
  const [toYearId, setToYearId] = useState(activeYearId);
  const [toClassId, setToClassId] = useState("");
  const [toSectionId, setToSectionId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!fromYearId && activeYearId) setFromYearId(activeYearId);
    if (!toYearId && activeYearId) setToYearId(activeYearId);
  }, [fromYearId, toYearId, activeYearId]);

  const fromClasses = useMemo(() => classes.filter((c) => !fromYearId || c.academic_year_id === fromYearId), [classes, fromYearId]);
  const fromSections = useMemo(() => sections.filter((s) => s.class_id === fromClassId), [sections, fromClassId]);
  const toClasses = useMemo(() => classes.filter((c) => !toYearId || c.academic_year_id === toYearId), [classes, toYearId]);
  const toSections = useMemo(() => sections.filter((s) => s.class_id === toClassId), [sections, toClassId]);

  useEffect(() => {
    if (fromClassId && fromClasses.some((c) => c.id === fromClassId)) return;
    setFromClassId(fromClasses[0]?.id ?? "");
    setFromSectionId("");
  }, [fromClasses, fromClassId]);

  useEffect(() => {
    if (toClassId && toClasses.some((c) => c.id === toClassId)) return;
    setToClassId(toClasses[0]?.id ?? "");
  }, [toClasses, toClassId]);

  useEffect(() => {
    if (toSectionId && toSections.some((s) => s.id === toSectionId)) return;
    setToSectionId(toSections[0]?.id ?? "");
  }, [toSections, toSectionId]);

  const matchedStudents = useMemo(() => {
    if (mode === "single") {
      const q = singleQuery.trim().toLowerCase();
      if (!q) return [];
      return students
        .filter((s) => s.active && (s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q)))
        .slice(0, 40);
    }
    if (!loaded || !fromClassId) return [];
    const q = tableSearch.trim().toLowerCase();
    return students
      .filter((s) => s.active && s.classId === fromClassId && (!fromSectionId || s.sectionId === fromSectionId))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q))
      .sort((a, b) => (Number(a.roll) || 9999) - (Number(b.roll) || 9999) || a.name.localeCompare(b.name));
  }, [mode, loaded, students, fromClassId, fromSectionId, singleQuery, tableSearch]);

  const getDecision = (id: string): Decision => decisions[id] ?? { outcome: "promote", reason: "" };

  const setOneDecision = (id: string, patch: Partial<Decision>) => {
    setDecisions((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? { outcome: "promote", reason: "" }), ...patch },
    }));
  };

  const setAllTo = (outcome: Outcome) => {
    setDecisions((prev) => {
      const next = { ...prev };
      matchedStudents.forEach((s) => {
        next[s.id] = { ...(next[s.id] ?? { outcome: "promote", reason: "" }), outcome };
      });
      return next;
    });
  };

  const summary = useMemo(() => {
    const counts: Record<Outcome, number> = {
      promote: 0,
      repeat: 0,
      pass_out: 0,
      left_out: 0,
      transfer_out: 0,
    };
    matchedStudents.forEach((s) => {
      counts[getDecision(s.id).outcome] += 1;
    });
    return counts;
  }, [matchedStudents, decisions]);

  const loadClassStudents = () => {
    if (!fromClassId) {
      toast.error(tx("पहिले कक्षा छान्नुहोस्।", "Select a class first."));
      return;
    }
    setLoaded(true);
    setTableSearch("");
  };

  const executePromotion = async () => {
    if (matchedStudents.length === 0) {
      toast.error(tx("पहिले विद्यार्थी लोड गर्नुहोस्।", "Load students first."));
      return;
    }
    const toPromote = matchedStudents.filter((s) => getDecision(s.id).outcome === "promote");
    if (toPromote.length > 0 && !toSectionId) {
      toast.error(tx("Promote गर्न लक्षित माथिल्लो कक्षा र सेक्सन छान्नुहोस्।", "Select target upper class and section for Promote outcomes."));
      return;
    }
    if (toPromote.length > 0 && toPromote.every((s) => s.sectionId === toSectionId)) {
      toast.error(tx("उही कक्षा/सेक्सनमा Promote गर्न मिल्दैन। अर्को माथिल्लो कक्षा छान्नुहोस्।", "Cannot promote into the same class/section. Choose an upper class."));
      return;
    }

    const msg = tx(`${matchedStudents.length} विद्यार्थीको Promotion/स्थिति लागू गर्ने? (Promote: ${summary.promote}, Repeat: ${summary.repeat}, Pass Out: ${summary.pass_out}, Left Out: ${summary.left_out}, Transfer Out: ${summary.transfer_out})`, `Execute promotion outcomes for ${matchedStudents.length} student(s)? (Promote: ${summary.promote}, Repeat: ${summary.repeat}, Pass Out: ${summary.pass_out}, Left Out: ${summary.left_out}, Transfer Out: ${summary.transfer_out})`);
    if (!confirm(msg)) return;

    setBusy(true);
    try {
      // 1. Promote: move section_students link to target section (automatically visible in all upper-class subjects)
      for (const s of toPromote) {
        if (s.sectionId && s.sectionId !== toSectionId) {
          await supabase.from("section_students").delete().eq("student_id", s.id).eq("section_id", s.sectionId);
        }
        await supabase.from("section_students").upsert({ section_id: toSectionId, student_id: s.id }, { onConflict: "section_id,student_id" });
      }

      // 2. Pass Out / Left Out / Transfer Out: deactivate student & record status/reason
      const exitRows = matchedStudents.filter((s) => {
        const o = getDecision(s.id).outcome;
        return o === "pass_out" || o === "left_out" || o === "transfer_out";
      });
      for (const s of exitRows) {
        const dec = getDecision(s.id);
        const statusVal = dec.outcome === "pass_out" ? "passed_out" : dec.outcome === "left_out" ? "left_out" : "transferred_out";
        const extUpd = await supabase
          .from("students")
          .update({ is_active: false, enrollment_status: statusVal, status_reason: dec.reason.trim() || null })
          .eq("id", s.id);
        if (extUpd.error) {
          await supabase.from("students").update({ is_active: false }).eq("id", s.id);
        }
      }

      toast.success(
        tx(`सफल भयो · Promote: ${summary.promote}, Repeat: ${summary.repeat}, Pass Out: ${summary.pass_out}, Left Out: ${summary.left_out}, Transfer Out: ${summary.transfer_out}`, `Executed · Promote: ${summary.promote}, Repeat: ${summary.repeat}, Pass Out: ${summary.pass_out}, Left Out: ${summary.left_out}, Transfer Out: ${summary.transfer_out}`),
      );
      setDecisions({});
      await onReload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Execution failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Switch Tabs */}
      <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setMode("class")}
          className={`inline-flex items-center gap-2 border-b-2 px-2 pb-2.5 text-sm font-semibold transition-colors ${mode === "class" ? "border-indigo-600 text-indigo-700 dark:text-indigo-300" : "border-transparent text-slate-500 hover:text-slate-700"}`}
        >
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          {tx("कक्षा अनुसार छान्नुहोस्", "Filter by Class")}
        </button>
        <button
          type="button"
          onClick={() => setMode("single")}
          className={`inline-flex items-center gap-2 border-b-2 px-2 pb-2.5 text-sm font-semibold transition-colors ${mode === "single" ? "border-indigo-600 text-indigo-700 dark:text-indigo-300" : "border-transparent text-slate-500 hover:text-slate-700"}`}
        >
          <UserSearch className="h-4 w-4" aria-hidden="true" />
          {tx("एकल विद्यार्थी खोज्नुहोस्", "Find Single Student")}
        </button>
      </div>

      {/* Filter Bar */}
      {mode === "class" ? (
        <div className="card grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1.4fr_1fr_auto]">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शैक्षिक सत्र", "Academic Session")}</label>
            <select className="field h-9 text-sm" value={fromYearId} onChange={(e) => { setFromYearId(e.target.value); setLoaded(false); }}>
              {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("कक्षा / कार्यक्रम", "Class / Program")}</label>
            <select className="field h-9 text-sm" value={fromClassId} onChange={(e) => { setFromClassId(e.target.value); setFromSectionId(""); setLoaded(false); }}>
              {fromClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("सेक्सन", "Section")}</label>
            <select className="field h-9 text-sm" value={fromSectionId} onChange={(e) => { setFromSectionId(e.target.value); setLoaded(false); }}>
              <option value="">{tx("-- सबै सेक्सन --", "-- All Sections --")}</option>
              {fromSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <button type="button" onClick={loadClassStudents} className="btn h-9 whitespace-nowrap px-4 text-sm">
            <Users className="h-4 w-4" aria-hidden="true" />
            {tx("विद्यार्थी लोड गर्नुहोस्", "Load Students")}
          </button>
        </div>
      ) : (
        <div className="card">
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("नाम, कोड वा रोल नं लेख्नुहोस्", "Search by name, code or roll...")}</label>
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="field h-9 pl-9 text-sm"
              placeholder={tx("विद्यार्थी खोज्नुहोस्...", "Type student name, code or roll...")}
              value={singleQuery}
              onChange={(e) => setSingleQuery(e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Results Table Card */}
      {(mode === "single" ? singleQuery.trim().length > 0 : loaded) && (
        <div className="card space-y-3">
          {/* Search + Count + Set All To pills */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {mode === "class" && (
                <div className="relative min-w-[200px] max-w-xs flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input
                    className="field h-9 pl-9 text-sm"
                    placeholder={tx("नाम, कोड वा रोल खोज्नुहोस्...", "Search by name, code or roll...")}
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                  />
                </div>
              )}
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 num dark:bg-slate-800 dark:text-slate-200">
                {tx(`${matchedStudents.length} विद्यार्थी`, `${matchedStudents.length} students`)}
              </span>
            </div>

            {canEdit && matchedStudents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("सबैलाई सेट गर्नुहोस्:", "Set all to:")}
                </span>
                {OUTCOMES.map((o) => {
                  const Icon = o.icon;
                  return (
                    <button
                      key={o.key}
                      type="button"
                      onClick={() => setAllTo(o.key)}
                      className={`inline-flex h-7 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition-colors ${o.cls}`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {tx(o.ne, o.en)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Target Class/Section Bar (only shown if any student is set to Promote) */}
          {summary.promote > 0 && canEdit && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 sm:grid-cols-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-800 dark:text-emerald-200">{tx("लक्षित वर्ष (Promote)", "Target Year (Promote)")}</label>
                <select className="field h-9 text-sm" value={toYearId} onChange={(e) => setToYearId(e.target.value)}>
                  {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-800 dark:text-emerald-200">{tx("लक्षित माथिल्लो कक्षा", "Target Upper Class")}</label>
                <select className="field h-9 text-sm" value={toClassId} onChange={(e) => setToClassId(e.target.value)}>
                  {toClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-emerald-800 dark:text-emerald-200">{tx("लक्षित सेक्सन", "Target Section")}</label>
                <select className="field h-9 text-sm" value={toSectionId} onChange={(e) => setToSectionId(e.target.value)}>
                  {toSections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
          )}

          {/* Promotion Table */}
          <div className="tbl-wrap max-h-[50vh] overflow-y-auto">
            <table className="tbl">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="w-10">#</th>
                  <th>{tx("विद्यार्थीको नाम", "Student Name")}</th>
                  <th>{tx("कोड", "Code")}</th>
                  <th>{tx("रोल", "Roll")}</th>
                  <th>{tx("हालको कक्षा", "Current")}</th>
                  <th>{tx("सेक्सन", "Section")}</th>
                  <th className="w-40">{tx("नतिजा", "Outcome")}</th>
                  <th className="w-44">{tx("कारण", "Reason")}</th>
                </tr>
              </thead>
              <tbody>
                {matchedStudents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs text-slate-500">
                      {tx("कुनै विद्यार्थी भेटिएन।", "No students found.")}
                    </td>
                  </tr>
                ) : (
                  matchedStudents.map((st, idx) => {
                    const dec = getDecision(st.id);
                    return (
                      <tr key={st.id}>
                        <td className="num text-slate-500">{idx + 1}</td>
                        <td className="font-semibold uppercase text-slate-900 dark:text-slate-100">{st.name}</td>
                        <td className="num text-slate-600">{st.code}</td>
                        <td className="num text-slate-600">{st.roll || "—"}</td>
                        <td className="text-slate-600">{st.classLabel || "—"}</td>
                        <td className="text-slate-600">{st.sectionLabel || "—"}</td>
                        <td>
                          <select
                            className="field h-8 text-xs font-medium"
                            disabled={!canEdit}
                            value={dec.outcome}
                            onChange={(e) => setOneDecision(st.id, { outcome: e.target.value as Outcome })}
                          >
                            {OUTCOMES.map((o) => <option key={o.key} value={o.key}>{tx(o.ne, o.en)}</option>)}
                          </select>
                        </td>
                        <td>
                          <input
                            className="field h-8 text-xs"
                            disabled={!canEdit}
                            placeholder={tx("ऐच्छिक...", "Optional...")}
                            value={dec.reason}
                            onChange={(e) => setOneDecision(st.id, { reason: e.target.value })}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Sticky Summary & Execute Bar */}
          {matchedStudents.length > 0 && (
            <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">{tx("सारांश:", "Summary:")}</span>
                {OUTCOMES.filter((o) => summary[o.key] > 0).map((o) => {
                  const Icon = o.icon;
                  return (
                    <span key={o.key} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold num ${o.badgeCls}`}>
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {tx(o.ne, o.en)}: {summary[o.key]}
                    </span>
                  );
                })}
              </div>
              {canEdit && (
                <button type="button" onClick={() => void executePromotion()} disabled={busy} className="btn h-9 px-4 text-sm">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {busy ? tx("लागू हुँदैछ...", "Executing...") : tx("Promotion लागू गर्नुहोस्", "Execute Promotion")}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
