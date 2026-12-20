import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Clock, Save, Trash2, Info, RefreshCw } from "lucide-react";
import { useT } from "../../lib/i18n";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { asRows } from "../../lib/crud";
import type { SqcClassItem, SqcPeriodTimeRow } from "../../hooks/useSqc";

interface Props {
  classes: SqcClassItem[];
  periodTimes: SqcPeriodTimeRow[];
  tableReady: boolean;
  onSave: (classId: string | null, periodNo: number, startTime: string, endTime: string) => Promise<string | null>;
  onClear: (classId: string | null, periodNo: number) => Promise<string | null>;
}

interface RoutineOption {
  id: string;
  program_name: string;
  academic_year_label: string;
  title: string;
}

const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

function to24h(hh: number, mm: number, ampm: string | undefined): string {
  let h = hh;
  const ap = (ampm ?? "").toUpperCase();
  if (ap === "PM" && h < 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/** Parses time ranges like "5:45-6:30AM", "7:35-8:20 AM", "13:00-13:45" into { start, end } 24h HH:MM. */
function parseTimeRange(raw: string): { start: string; end: string } | null {
  const clean = raw.replace(/\s+/g, "").replace(/[–—]/g, "-");
  const m = /^(\d{1,2}):(\d{2})(AM|PM|am|pm)?-(\d{1,2}):(\d{2})(AM|PM|am|pm)?$/.exec(clean);
  if (!m) return null;
  const sH = Number(m[1]);
  const sM = Number(m[2]);
  const sAp = m[3];
  const eH = Number(m[4]);
  const eM = Number(m[5]);
  const eAp = m[6];
  // Inherit AM/PM from end part if start omits it (e.g. "5:45-6:30AM")
  const resolvedStartAp = sAp || eAp;
  const start = to24h(sH, sM, resolvedStartAp);
  const end = to24h(eH, eM, eAp || sAp);
  if (end <= start) return null;
  return { start, end };
}

export default function SqcPeriodTimesSetup({ classes, periodTimes, tableReady, onSave, onClear }: Props) {
  const { tx } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [scope, setScope] = useState<"all" | "program">("all");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [drafts, setDrafts] = useState<Record<number, { start: string; end: string }>>({});
  const [savingNo, setSavingNo] = useState<number | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Sync from Daily Class Routine
  const [routines, setRoutines] = useState<RoutineOption[]>([]);
  const [selectedRoutineId, setSelectedRoutineId] = useState("");
  const [syncingRoutine, setSyncingRoutine] = useState(false);

  const activeClassId = scope === "program" ? selectedClassId || null : null;

  useEffect(() => {
    if (!orgId) {
      setRoutines([]);
      return;
    }
    void supabase
      .from("daily_routines")
      .select("id,program_name,academic_year_label,title")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .then((res) => {
        if (!res.error) {
          const list = asRows<RoutineOption>(res.data);
          setRoutines(list);
          if (list.length > 0) setSelectedRoutineId((prev) => prev || list[0].id);
        }
      });
  }, [orgId]);

  useEffect(() => {
    if (scope === "program" && !selectedClassId && classes.length > 0) {
      setSelectedClassId(classes[0].id);
    }
  }, [scope, selectedClassId, classes]);

  useEffect(() => {
    const next: Record<number, { start: string; end: string }> = {};
    for (const p of PERIODS) {
      const specific = activeClassId
        ? periodTimes.find((r) => r.classId === activeClassId && r.periodNo === p)
        : undefined;
      const def = periodTimes.find((r) => r.classId === null && r.periodNo === p);
      const src = specific ?? (scope === "all" ? def : undefined);
      next[p] = {
        start: src?.startTime ?? "",
        end: src?.endTime ?? "",
      };
    }
    setDrafts(next);
  }, [activeClassId, scope, periodTimes]);

  const updateDraft = (p: number, field: "start" | "end", val: string) => {
    setDrafts((prev) => ({
      ...prev,
      [p]: { ...(prev[p] ?? { start: "", end: "" }), [field]: val },
    }));
  };

  const handleSyncFromRoutine = async () => {
    if (!selectedRoutineId) {
      toast.error(tx("पहिले दैनिक कक्षा तालिका छान्नुहोस्।", "Select a daily routine first."));
      return;
    }
    setSyncingRoutine(true);
    const res = await supabase
      .from("daily_routine_slots")
      .select("slot_order,time_range,is_break")
      .eq("routine_id", selectedRoutineId)
      .order("slot_order", { ascending: true });
    setSyncingRoutine(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    const teachingSlots = asRows<{ slot_order: number; time_range: string; is_break: boolean }>(res.data).filter(
      (s) => !s.is_break,
    );
    if (!teachingSlots.length) {
      toast.error(tx("यस रूटिनमा कुनै पिरियड समय भेटिएन।", "No period slots found in this routine."));
      return;
    }
    const next: Record<number, { start: string; end: string }> = { ...drafts };
    let applied = 0;
    teachingSlots.slice(0, PERIODS.length).forEach((s, idx) => {
      const parsed = parseTimeRange(s.time_range);
      if (parsed) {
        next[idx + 1] = parsed;
        applied += 1;
      }
    });
    if (!applied) {
      toast.error(tx("रूटिनको समय ढाँचा पढ्न सकिएन। उदाहरण: 5:45-6:30AM", "Could not parse routine time ranges. Example: 5:45-6:30AM"));
      return;
    }
    setDrafts(next);
    toast.success(tx(`रूटिनबाट ${applied} घण्टीको समय तानियो। सुरक्षित गर्न 'भरिएका सबै सेभ गर्नुहोस्' थिच्नुहोस्।`, `Imported ${applied} period times from routine. Click 'Save all filled' to persist.`));
  };

  const handleSaveOne = async (p: number) => {
    if (scope === "program" && !activeClassId) {
      toast.error(tx("पहिले कार्यक्रम / कक्षा छनोट गर्नुहोस्।", "Select a program / class first."));
      return;
    }
    const row = drafts[p];
    if (!row?.start || !row?.end) {
      toast.error(tx("सुरु र समाप्त समय दुबै भर्नुहोस्।", "Enter both start and end time."));
      return;
    }
    if (row.end <= row.start) {
      toast.error(tx("समाप्त समय सुरु समयभन्दा पछाडि हुनुपर्छ।", "End time must be after start time."));
      return;
    }
    setSavingNo(p);
    const err = await onSave(activeClassId, p, row.start, row.end);
    setSavingNo(null);
    if (err) toast.error(err);
    else toast.success(tx(`घण्टी ${p} को समय सुरक्षित भयो।`, `Period ${p} time saved.`));
  };

  const handleClearOne = async (p: number) => {
    if (scope === "program" && !activeClassId) return;
    setSavingNo(p);
    const err = await onClear(activeClassId, p);
    setSavingNo(null);
    if (err) toast.error(err);
    else toast.success(tx(`घण्टी ${p} को समय हटाइयो।`, `Period ${p} time cleared.`));
  };

  const handleSaveAll = async () => {
    if (scope === "program" && !activeClassId) {
      toast.error(tx("पहिले कार्यक्रम / कक्षा छनोट गर्नुहोस्।", "Select a program / class first."));
      return;
    }
    const toSave = PERIODS.filter((p) => drafts[p]?.start && drafts[p]?.end && drafts[p].end > drafts[p].start);
    if (!toSave.length) {
      toast.error(tx("सेभ गर्न वैध सुरु/समाप्त समय भएका घण्टी छैनन्।", "No valid period times to save."));
      return;
    }
    setSavingAll(true);
    let fail: string | null = null;
    for (const p of toSave) {
      const err = await onSave(activeClassId, p, drafts[p].start, drafts[p].end);
      if (err) {
        fail = err;
        break;
      }
    }
    setSavingAll(false);
    if (fail) toast.error(fail);
    else toast.success(tx(`${toSave.length} घण्टीको समय सुरक्षित भयो।`, `Saved ${toSave.length} period times.`));
  };

  return (
    <div className="card space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            {tx("पिरियड (घण्टी) समय सेटअप", "Period time setup")}
          </h2>
          <p className="text-xs text-slate-500">
            {tx("सबै कार्यक्रमका लागि एउटै डिफल्ट समय, कार्यक्रम अनुसार फरक समय, वा दैनिक कक्षा तालिका (Routine) बाट सीधै समय तान्नुहोस्।", "Set default times for all programs, override per program/class, or sync directly from a Daily Class Routine.")}
          </p>
        </div>
        <button type="button" className="btn-primary text-xs" disabled={savingAll || !tableReady} onClick={handleSaveAll}>
          <Save className="h-4 w-4" aria-hidden="true" />
          {savingAll ? tx("सेभ हुँदैछ…", "Saving…") : tx("भरिएका सबै सेभ गर्नुहोस्", "Save all filled")}
        </button>
      </div>

      {!tableReady && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx("पिरियड समय सुरक्षित गर्न Supabase मा v18 SQL migration (sqc_period_times) चलाउनुहोस्।", "Run the v18 SQL migration (sqc_period_times) in Supabase to persist period times.")}</span>
        </div>
      )}

      {/* Sync from Daily Class Routine */}
      {routines.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 dark:border-indigo-900 dark:bg-indigo-950/30">
          <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-200">
            {tx("दैनिक कक्षा तालिकाबाट समय तान्नुहोस्:", "Sync from Daily Routine:")}
          </span>
          <select
            className="field max-w-xs py-1 text-xs"
            value={selectedRoutineId}
            onChange={(e) => setSelectedRoutineId(e.target.value)}
          >
            {routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.program_name} · {r.academic_year_label || "—"} — {r.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={syncingRoutine}
            onClick={handleSyncFromRoutine}
            className="btn-primary py-1 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingRoutine ? "animate-spin" : ""}`} aria-hidden="true" />
            {tx("रूटिनको समय भर्नुहोस्", "Sync routine times")}
          </button>
        </div>
      )}

      {/* Scope toggle */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
        <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{tx("लागू हुने क्षेत्र:", "Apply to:")}</span>
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${scope === "all" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
          >
            {tx("सबै कार्यक्रमका लागि (Default)", "All programs (Default)")}
          </button>
          <button
            type="button"
            onClick={() => setScope("program")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${scope === "program" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
          >
            {tx("कार्यक्रम / कक्षा अनुसार", "Per program / class")}
          </button>
        </div>

        {scope === "program" && (
          <select
            className="field max-w-xs py-1.5 text-xs"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            aria-label={tx("कार्यक्रम / कक्षा छान्नुहोस्", "Select program / class")}
          >
            {classes.length === 0 ? (
              <option value="">{tx("कुनै कक्षा छैन", "No classes available")}</option>
            ) : (
              classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))
            )}
          </select>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
              <th className="py-2 pr-3">{tx("घण्टी", "Period")}</th>
              <th className="py-2 pr-3">{tx("सुरु समय", "Start time")}</th>
              <th className="py-2 pr-3">{tx("समाप्त समय", "End time")}</th>
              <th className="py-2 pr-3">{tx("स्थिति", "Source")}</th>
              <th className="py-2 pr-3 text-right">{tx("कार्य", "Action")}</th>
            </tr>
          </thead>
          <tbody>
            {PERIODS.map((p) => {
              const specific = activeClassId
                ? periodTimes.find((r) => r.classId === activeClassId && r.periodNo === p)
                : undefined;
              const def = periodTimes.find((r) => r.classId === null && r.periodNo === p);
              const draft = drafts[p] ?? { start: "", end: "" };
              const busy = savingNo === p;
              return (
                <tr key={p} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2 pr-3 font-semibold">{tx(`घण्टी ${p}`, `Period ${p}`)}</td>
                  <td className="py-2 pr-3">
                    <input
                      type="time"
                      className="field w-36 py-1 text-xs"
                      value={draft.start}
                      onChange={(e) => updateDraft(p, "start", e.target.value)}
                    />
                  </td>
                  <td className="py-2 pr-3">
                    <input
                      type="time"
                      className="field w-36 py-1 text-xs"
                      value={draft.end}
                      onChange={(e) => updateDraft(p, "end", e.target.value)}
                    />
                  </td>
                  <td className="py-2 pr-3 text-xs">
                    {scope === "program" ? (
                      specific ? (
                        <span className="badge badge-success">{tx("कार्यक्रम अनुसार सेट", "Program override")}</span>
                      ) : def ? (
                        <span className="text-slate-500">{tx(`डिफल्ट: ${def.startTime}–${def.endTime}`, `Default: ${def.startTime}–${def.endTime}`)}</span>
                      ) : (
                        <span className="text-slate-400">{tx("सेट छैन", "Not set")}</span>
                      )
                    ) : def ? (
                      <span className="badge badge-success">{tx("सबैका लागि सेट", "Default saved")}</span>
                    ) : (
                      <span className="text-slate-400">{tx("सेट छैन", "Not set")}</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy || !tableReady}
                        onClick={() => handleSaveOne(p)}
                        className="btn-ghost px-2 py-1 text-xs text-indigo-700 dark:text-indigo-300"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" /> {tx("सेभ", "Save")}
                      </button>
                      {(scope === "program" ? Boolean(specific) : Boolean(def)) && (
                        <button
                          type="button"
                          disabled={busy || !tableReady}
                          onClick={() => handleClearOne(p)}
                          className="btn-ghost px-2 py-1 text-xs text-rose-600"
                          title={tx("हटाउनुहोस्", "Clear")}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> {tx("हटाउ", "Clear")}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
