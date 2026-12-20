import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Clock, Plus, Save, Trash2, X, Info, Coffee } from "lucide-react";
import { useT } from "../../lib/i18n";
import { generateSlotsFromTemplate } from "../../lib/routineHelpers";
import type {
  RoutineSeason,
  RoutineShift,
  RoutineTimeTemplate,
  TimeTemplateDraft,
} from "../../hooks/useDailyRoutines";

interface Props {
  open: boolean;
  onClose: () => void;
  templates: RoutineTimeTemplate[];
  tableReady: boolean;
  onSave: (draft: TimeTemplateDraft) => Promise<string | null>;
  onDelete: (id: string) => Promise<string | null>;
}

const EMPTY_FORM: TimeTemplateDraft = {
  name: "",
  season: "winter",
  shift: "morning",
  start_time: "05:45",
  period_minutes: 40,
  total_periods: 5,
  break_after_period: 2,
  break_minutes: 20,
};

export default function TimeTemplatesModal({
  open,
  onClose,
  templates,
  tableReady,
  onSave,
  onDelete,
}: Props) {
  const { tx } = useT();
  const [form, setForm] = useState<TimeTemplateDraft>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const previewSlots = useMemo(() => generateSlotsFromTemplate(form), [form]);

  if (!open) return null;

  const seasonLabel = (s: RoutineSeason) =>
    ({ winter: tx("जाडो", "Winter"), summer: tx("गर्मी", "Summer"), all: tx("सधैँ", "All-year") })[s];
  const shiftLabel = (sh: RoutineShift) =>
    ({ morning: tx("बिहान", "Morning"), day: tx("दिउँसो", "Day"), evening: tx("बेलुकी", "Evening") })[sh];

  const breakAfterOptions = Array.from({ length: Math.max(0, form.total_periods - 1) }, (_, idx) => idx + 1);

  const selectTemplateForEdit = (tpl: RoutineTimeTemplate) => {
    setForm({
      id: tpl.id,
      name: tpl.name,
      season: tpl.season,
      shift: tpl.shift,
      start_time: tpl.start_time,
      period_minutes: tpl.period_minutes,
      total_periods: tpl.total_periods,
      break_after_period: tpl.break_after_period,
      break_minutes: tpl.break_minutes,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error(tx("टेम्प्लेटको नाम भर्नुहोस्।", "Please enter a template name."));
      return;
    }
    setSaving(true);
    const err = await onSave(form);
    setSaving(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("पिरियड समय टेम्प्लेट सुरक्षित भयो।", "Period time template saved."));
    setForm(EMPTY_FORM);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:hidden">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Indigo Header */}
        <div className="flex items-start justify-between bg-gradient-to-r from-indigo-600 to-indigo-700 px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {tx("पिरियड समय टेम्प्लेट सेटिङ (मौसम / सिफ्ट / ब्रेक)", "Period Time Template Settings (Season / Shift / Break)")}
              </h3>
              <p className="text-xs text-indigo-100">
                {tx("जाडो, गर्मी, बिहान, दिउँसो र बेलुकीको कक्षा समय तथा ब्रेक कुन घण्टीपछि राख्ने यहाँबाट सच्याउन वा थप्न सकिन्छ।", "Configure Winter/Summer/Morning/Day/Evening class timings and choose which period the break follows.")}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
            onClick={onClose}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto p-5">
          {!tableReady && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {tx("समय टेम्प्लेट डेटाबेसमा सुरक्षित गर्न Supabase SQL Editor मा v22 SQL migration चलाउनुहोस्।", "Run the v22 SQL migration in Supabase SQL Editor to save custom templates permanently.")}
              </span>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-5">
            {/* LEFT: Saved Templates List */}
            <div className="space-y-2.5 lg:col-span-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {tx("उपलब्ध टेम्प्लेटहरू", "Saved Templates")} ({templates.length})
                </span>
                <button
                  type="button"
                  className="btn-ghost px-2 py-1 text-xs text-indigo-600"
                  onClick={() => setForm(EMPTY_FORM)}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {tx("नयाँ", "New")}
                </button>
              </div>

              <div className="space-y-2">
                {templates.map((tpl) => {
                  const isSelected = form.id === tpl.id;
                  const gen = generateSlotsFromTemplate(tpl);
                  const first = gen[0]?.start ?? tpl.start_time;
                  const last = gen[gen.length - 1]?.end ?? "";
                  return (
                    <div
                      key={tpl.id}
                      className={`cursor-pointer rounded-xl border p-3 transition-all ${
                        isSelected
                          ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500 dark:border-indigo-400 dark:bg-indigo-950/40"
                          : "border-slate-200 bg-slate-50/50 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800/40"
                      }`}
                      onClick={() => selectTemplateForEdit(tpl)}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {tpl.name}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200">
                              {seasonLabel(tpl.season)} · {shiftLabel(tpl.shift)}
                            </span>
                            <span>
                              {first}–{last} ({tpl.period_minutes}m × {tpl.total_periods})
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-700 dark:text-amber-300">
                            <Coffee className="h-3 w-3" aria-hidden="true" />
                            {tpl.break_after_period > 0 && tpl.break_minutes > 0
                              ? tx(`P${tpl.break_after_period} पछि ${tpl.break_minutes} मि. ब्रेक`, `${tpl.break_minutes}m break after P${tpl.break_after_period}`)
                              : tx("ब्रेक छैन", "No break")}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                          title={tx("मेटाउनुहोस्", "Delete")}
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!window.confirm(tx("यो समय टेम्प्लेट मेटाउने?", "Delete this time template?"))) return;
                            const err = await onDelete(tpl.id);
                            if (err) toast.error(err);
                            else {
                              toast.success(tx("टेम्प्लेट मेटियो।", "Template deleted."));
                              if (form.id === tpl.id) setForm(EMPTY_FORM);
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: Editor Form + Live Preview */}
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-700 dark:bg-slate-800/30 lg:col-span-3"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700">
                <h4 className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  {form.id ? tx("टेम्प्लेट सम्पादन गर्नुहोस्", "Edit Time Template") : tx("नयाँ समय टेम्प्लेट थप्नुहोस्", "Add New Time Template")}
                </h4>
                {form.id && (
                  <button
                    type="button"
                    className="text-[11px] font-medium text-slate-500 hover:text-indigo-600"
                    onClick={() => setForm(EMPTY_FORM)}
                  >
                    {tx("+ नयाँ बनाउनुहोस्", "+ Switch to new")}
                  </button>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tx("टेम्प्लेटको नाम *", "Template name *")}
                </label>
                <input
                  className="field mt-1 text-sm"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Winter · Morning (5:45, 40m)"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tx("मौसम (Season)", "Season")}
                  </label>
                  <select
                    className="field mt-1 text-sm"
                    value={form.season}
                    onChange={(e) => setForm({ ...form, season: e.target.value as RoutineSeason })}
                  >
                    <option value="winter">{tx("जाडो (Winter)", "Winter")}</option>
                    <option value="summer">{tx("गर्मी (Summer)", "Summer")}</option>
                    <option value="all">{tx("सधैँ (All-year)", "All-year")}</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tx("सिफ्ट (Shift)", "Shift")}
                  </label>
                  <select
                    className="field mt-1 text-sm"
                    value={form.shift}
                    onChange={(e) => setForm({ ...form, shift: e.target.value as RoutineShift })}
                  >
                    <option value="morning">{tx("बिहान (Morning)", "Morning")}</option>
                    <option value="day">{tx("दिउँसो (Day)", "Day")}</option>
                    <option value="evening">{tx("बेलुकी / साँझ (Evening)", "Evening")}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tx("सुरु समय *", "Start time *")}
                  </label>
                  <input
                    type="time"
                    className="field mt-1 text-sm"
                    required
                    value={form.start_time}
                    onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tx("पिरियड समय (मिनेट) *", "Period (min) *")}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={180}
                    className="field mt-1 text-sm"
                    required
                    value={form.period_minutes}
                    onChange={(e) => setForm({ ...form, period_minutes: Number(e.target.value) || 40 })}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tx("जम्मा घण्टी *", "Total periods *")}
                  </label>
                  <select
                    className="field mt-1 text-sm"
                    value={form.total_periods}
                    onChange={(e) => {
                      const nextTotal = Number(e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        total_periods: nextTotal,
                        break_after_period: Math.min(prev.break_after_period, Math.max(0, nextTotal - 1)),
                      }));
                    }}
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Selectable Break After Period + Break Duration */}
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-800/70 dark:bg-amber-950/20">
                <div>
                  <label className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {tx("ब्रेक कुन घण्टीपछि?", "Break after which period?")}
                  </label>
                  <select
                    className="field mt-1 text-sm"
                    value={form.break_after_period}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setForm((prev) => ({
                        ...prev,
                        break_after_period: val,
                        break_minutes: val === 0 ? 0 : prev.break_minutes || 20,
                      }));
                    }}
                  >
                    <option value={0}>{tx("ब्रेक छैन (No break)", "No break")}</option>
                    {breakAfterOptions.map((n) => (
                      <option key={n} value={n}>
                        {tx(`P${n} (${n} औँ घण्टीपछि)`, `After Period ${n} (P${n})`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {tx("ब्रेक अवधि (मिनेट)", "Break duration (min)")}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    disabled={form.break_after_period === 0}
                    className="field mt-1 text-sm disabled:opacity-50"
                    value={form.break_after_period === 0 ? 0 : form.break_minutes}
                    onChange={(e) => setForm({ ...form, break_minutes: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>

              {/* Live Auto-Calculated Slot Preview */}
              <div className="space-y-2 rounded-xl border border-indigo-100 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                <div className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                  {tx("स्वतः गणना भएको घण्टी समय पूर्वावलोकन (Live Preview):", "Auto-calculated periods preview:")}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {previewSlots.map((s, idx) => (
                    <span
                      key={idx}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                        s.isBreak
                          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                          : "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      }`}
                    >
                      <strong>{s.label}</strong>
                      <span>{s.timeRange}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button type="button" className="btn-ghost text-xs" onClick={onClose}>
                  {tx("बन्द गर्नुहोस्", "Close")}
                </button>
                <button type="submit" disabled={saving || !tableReady} className="btn text-xs">
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {saving ? tx("सेभ हुँदैछ…", "Saving…") : tx("टेम्प्लेट सुरक्षित गर्नुहोस्", "Save Template")}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
