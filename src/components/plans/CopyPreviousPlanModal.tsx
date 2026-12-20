import { useEffect, useState } from "react";
import { Copy, Sparkles, X, Check } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import { displayDate } from "../../lib/dates";
import BsDateInput from "../common/BsDateInput";
import { scheduleUnitsSequentially } from "../../lib/planScheduler";
import type { UnitDraft } from "../../hooks/usePlanning";

interface Props {
  open: boolean;
  currentCsId: string;
  currentSubjectLabel: string;
  defaultStartDate: string;
  offDates: Set<string>;
  weeklyOff: number[];
  onClose: () => void;
  onCopy: (units: UnitDraft[]) => Promise<boolean>;
}

interface SourcePlanGroup {
  classSubjectId: string;
  yearName: string;
  className: string;
  subjectName: string;
  units: UnitDraft[];
}

export default function CopyPreviousPlanModal({
  open,
  currentCsId,
  currentSubjectLabel,
  defaultStartDate,
  offDates,
  weeklyOff,
  onClose,
  onCopy,
}: Props) {
  const { tx, pick } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const [loading, setLoading] = useState(false);
  const [groups, setGroups] = useState<SourcePlanGroup[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [autoSchedule, setAutoSchedule] = useState(true);
  const [anchorStart, setAnchorStart] = useState(defaultStartDate);
  const [copying, setCopying] = useState(false);

  useEffect(() => {
    setAnchorStart(defaultStartDate);
  }, [defaultStartDate]);

  useEffect(() => {
    if (!open || !orgId || !currentCsId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        // Find current subject_id so we prioritize previous-year plans of the same subject
        const curCs = await supabase.from("class_subjects").select("subject_id").eq("id", currentCsId).maybeSingle();
        const subjectId = (curCs.data as { subject_id: string } | null)?.subject_id ?? null;

        const allCsRes = await supabase
          .from("class_subjects")
          .select("id,class_id,subject_id")
          .eq("org_id", orgId)
          .neq("id", currentCsId);
        const allCs = asRows<{ id: string; class_id: string; subject_id: string }>(allCsRes.data);
        if (!allCs.length) {
          if (!cancelled) setGroups([]);
          return;
        }

        // Prioritize same subject_id first, otherwise include all campus subjects with units
        const sameSubjIds = subjectId ? allCs.filter((c) => c.subject_id === subjectId).map((c) => c.id) : [];
        const targetIds = sameSubjIds.length ? sameSubjIds : allCs.map((c) => c.id);

        const unitsRes = await supabase
          .from("course_units")
          .select("class_subject_id,unit_no,title,topics,planned_lh,start_date,end_date,methods,materials,assessment")
          .in("class_subject_id", targetIds)
          .is("archived_at", null)
          .order("unit_no");

        const rawUnits = asRows<{
          class_subject_id: string;
          unit_no: number;
          title: string;
          topics: string;
          planned_lh: number;
          start_date: string | null;
          end_date: string | null;
          methods: string;
          materials: string;
          assessment: string;
        }>(unitsRes.data);

        const csWithUnits = [...new Set(rawUnits.map((u) => u.class_subject_id))];
        if (!csWithUnits.length) {
          if (!cancelled) setGroups([]);
          return;
        }

        const matchedCs = allCs.filter((c) => csWithUnits.includes(c.id));
        const [clRes, sjRes, yrRes] = await Promise.all([
          supabase.from("classes").select("id,name,name_en,academic_year_id").in("id", [...new Set(matchedCs.map((c) => c.class_id))]),
          supabase.from("subjects").select("id,name,name_en").in("id", [...new Set(matchedCs.map((c) => c.subject_id))]),
          supabase.from("academic_years").select("id,name").eq("org_id", orgId),
        ]);

        const clMap = new Map(asRows<{ id: string; name: string; name_en: string | null; academic_year_id: string }>(clRes.data).map((c) => [c.id, c]));
        const sjMap = new Map(asRows<{ id: string; name: string; name_en: string | null }>(sjRes.data).map((s) => [s.id, s]));
        const yrMap = new Map(asRows<{ id: string; name: string }>(yrRes.data).map((y) => [y.id, y.name]));

        const built: SourcePlanGroup[] = matchedCs.map((cs) => {
          const cl = clMap.get(cs.class_id);
          const sj = sjMap.get(cs.subject_id);
          const yrName = cl?.academic_year_id ? yrMap.get(cl.academic_year_id) ?? "—" : "—";
          return {
            classSubjectId: cs.id,
            yearName: yrName,
            className: cl ? pick(cl.name, cl.name_en) : "—",
            subjectName: sj ? pick(sj.name, sj.name_en) : "—",
            units: rawUnits
              .filter((u) => u.class_subject_id === cs.id)
              .map((u) => ({
                unitNo: u.unit_no,
                title: u.title,
                topics: u.topics || "",
                plannedLh: Number(u.planned_lh) || 0,
                startDate: u.start_date || "",
                endDate: u.end_date || "",
                methods: u.methods || "",
                materials: u.materials || "",
                assessment: u.assessment || "",
              })),
          };
        });

        if (!cancelled) {
          setGroups(built);
          setSelectedId(built[0]?.classSubjectId ?? "");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, orgId, currentCsId, pick]);

  if (!open) return null;

  const activeGroup = groups.find((g) => g.classSubjectId === selectedId) ?? null;
  const previewUnits = activeGroup
    ? autoSchedule && anchorStart
      ? scheduleUnitsSequentially(activeGroup.units, anchorStart, offDates, weeklyOff)
      : activeGroup.units
    : [];

  const handleConfirm = async () => {
    if (!previewUnits.length) return;
    setCopying(true);
    const ok = await onCopy(previewUnits);
    setCopying(false);
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Copy className="h-5 w-5 shrink-0" aria-hidden="true" />
              {tx("अघिल्लो वर्षको वार्षिक योजना सार्नुहोस्", "Copy Annual Plan from Previous Year")}
            </h2>
            <p className="truncate text-xs text-indigo-100">{currentSubjectLabel}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {loading && <p className="text-sm text-slate-500 dark:text-slate-400">{tx("पुराना योजनाहरू खोजिँदैछ…", "Searching previous plans…")}</p>}

          {!loading && groups.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              {tx("अघिल्लो वर्ष वा अन्य कक्षामा कुनै वार्षिक योजना भेटिएन।", "No previous-year annual plans found to copy.")}
            </div>
          )}

          {!loading && groups.length > 0 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="mb-1 block font-semibold text-slate-700 dark:text-slate-300">
                    {tx("सार्ने स्रोत योजना छान्नुहोस् *", "Select source plan *")}
                  </span>
                  <select className="field text-sm" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                    {groups.map((g) => (
                      <option key={g.classSubjectId} value={g.classSubjectId}>
                        [{g.yearName}] {g.className} · {g.subjectName} ({g.units.length} {tx("एकाइ", "units")})
                      </option>
                    ))}
                  </select>
                </label>

                <BsDateInput
                  label={tx("नयाँ वर्षको कक्षा सुरु मिति (क्यालेन्डर अनुसार)", "New year class start date (from calendar)")}
                  value={anchorStart}
                  onChange={setAnchorStart}
                />
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-3 text-xs font-semibold text-indigo-900 dark:border-indigo-500/40 dark:bg-indigo-950/40 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={autoSchedule}
                  onChange={(e) => setAutoSchedule(e.target.checked)}
                  className="h-4 w-4 rounded border-indigo-300 text-indigo-600"
                />
                <Sparkles className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {tx("नयाँ वर्षको विभागीय शैक्षिक क्यालेन्डर (बिदा/शनिबार कटाएर) अनुसार सबै एकाइको मिति स्वतः भर्नुहोस्", "Auto-fill all unit dates using this year's Department Academic Calendar (skipping holidays & weekly off)")}
              </label>

              {previewUnits.length > 0 && (
                <div className="max-h-60 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="tbl text-xs">
                    <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                      <tr>
                        <th>#</th>
                        <th>{tx("एकाइ", "Unit")}</th>
                        <th className="text-right">LH</th>
                        <th>{tx("नयाँ सुरु मिति", "New From")}</th>
                        <th>{tx("नयाँ अन्त्य मिति", "New To")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {previewUnits.map((u, i) => (
                        <tr key={i}>
                          <td className="num font-semibold">{u.unitNo}</td>
                          <td className="font-medium">{u.title}</td>
                          <td className="num text-right">{u.plannedLh}</td>
                          <td className="num whitespace-nowrap">{u.startDate ? displayDate(u.startDate, datePref) : "—"}</td>
                          <td className="num whitespace-nowrap">{u.endDate ? displayDate(u.endDate, datePref) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
            <button type="button" className="btn-ghost" onClick={onClose}>{tx("रद्द", "Cancel")}</button>
            <button
              type="button"
              disabled={!previewUnits.length || copying}
              onClick={() => void handleConfirm()}
              className="btn inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {copying ? tx("सारिँदैछ…", "Copying…") : tx(`योजना सार्नुहोस् (${previewUnits.length})`, `Copy Plan (${previewUnits.length})`)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
