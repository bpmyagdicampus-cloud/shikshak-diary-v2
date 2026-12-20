import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { adIsoToBs } from "../lib/dates";
import { todayIso, type CalEvent } from "../lib/calendarDays";
import { useActiveYearSystem } from "../hooks/useActiveYearSystem";
import BsDateInput from "../components/common/BsDateInput";
import CalendarGrid from "../components/calendar/CalendarGrid";
import RecordModal from "../components/common/RecordModal";

/** वार्षिक भित्तेपात्रो: सूची (फिल्टर सहित) र क्यालेन्डर; admin ले थप्ने/सम्पादन/निष्क्रिय */

interface EventRow {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  startDate: string;
  endDate: string | null;
  teachingOff: boolean;
  campusOpen: boolean;
  isActive: boolean;
}

interface Draft {
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  startDate: string;
  multi: boolean;
  endDate: string;
  holiday: boolean;
  campusOpen: boolean;
  active: boolean;
}

const BS_MONTHS: { ne: string; en: string }[] = [
  { ne: "बैशाख", en: "Baisakh" }, { ne: "जेठ", en: "Jestha" }, { ne: "असार", en: "Ashad" },
  { ne: "साउन", en: "Shrawan" }, { ne: "भदौ", en: "Bhadra" }, { ne: "असोज", en: "Ashwin" },
  { ne: "कार्तिक", en: "Kartik" }, { ne: "मंसिर", en: "Mangsir" }, { ne: "पुष", en: "Poush" },
  { ne: "माघ", en: "Magh" }, { ne: "फागुन", en: "Falgun" }, { ne: "चैत", en: "Chaitra" },
];

const blank = (): Draft => ({ title: "", titleEn: "", description: "", descriptionEn: "", startDate: todayIso(), multi: false, endDate: "", holiday: false, campusOpen: false, active: true });

const SEL = "h-10 sm:h-9 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm";
const CARD = "rounded-xl border border-slate-200 bg-white shadow-sm";

export default function AnnualCalendar() {
  const { tx, lang, pick } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const system = useActiveYearSystem(orgId);
  const canEdit = can.campusAdmin;

  const [rows, setRows] = useState<EventRow[]>([]);
  const [weeklyOff, setWeeklyOff] = useState<number[]>([6]);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<"list" | "calendar">("list");
  const [fYear, setFYear] = useState<string>("");
  const [fMonth, setFMonth] = useState<string>("");
  const [fShow, setFShow] = useState<"all" | "holiday" | "event" | "active" | "inactive">("all");
  const [modal, setModal] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    let { data, error } = await supabase
      .from("calendar_events")
      .select("id,title,title_en,description:notes,description_en:notes_en,start_date,end_date,teaching_off,campus_open,is_active")
      .eq("org_id", orgId)
      .order("start_date");
    if (error) {
      const fb = await supabase
        .from("calendar_events")
        .select("id,title,description:notes,start_date,end_date,teaching_off,campus_open,is_active")
        .eq("org_id", orgId)
        .order("start_date");
      data = fb.data as typeof data;
      error = fb.error;
    }
    if (error) toast.error(error.message);
    setRows(
      asRows<{ id: string; title: string; title_en?: string | null; description: string; description_en?: string | null; start_date: string; end_date: string | null; teaching_off: boolean; campus_open: boolean; is_active: boolean }>(data).map((e) => ({
        id: e.id, title: e.title, titleEn: e.title_en ?? "", description: e.description, descriptionEn: e.description_en ?? "",
        startDate: e.start_date, endDate: e.end_date, teachingOff: e.teaching_off, campusOpen: e.campus_open, isActive: e.is_active,
      }))
    );
    const s = await supabase.from("campus_calendar_settings").select("weekly_off_days").eq("org_id", orgId).maybeSingle();
    if (s.data) setWeeklyOff((s.data as { weekly_off_days: number[] }).weekly_off_days ?? [6]);
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  /* ---- फिल्टर ---- */
  const bsOf = (iso: string) => adIsoToBs(iso).split("-").map(Number);
  const yearOptions = useMemo(() => {
    const ys = new Set<number>([bsOf(todayIso())[0]]);
    rows.forEach((r) => ys.add(bsOf(r.startDate)[0]));
    return [...ys].sort((a, b) => b - a);
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = rows.filter((r) => {
    const [y, m] = bsOf(r.startDate);
    if (fYear && y !== Number(fYear)) return false;
    if (fMonth && m !== Number(fMonth)) return false;
    if (fShow === "holiday") return r.teachingOff;
    if (fShow === "event") return !r.teachingOff;
    if (fShow === "active") return r.isActive;
    if (fShow === "inactive") return !r.isActive;
    return true;
  });

  const calEvents: CalEvent[] = rows.filter((r) => r.isActive).map((r) => ({
    id: r.id, title: pick(r.title, r.titleEn || null), description: pick(r.description, r.descriptionEn || null), eventType: r.teachingOff ? "holiday" : new RegExp("\u092a\u0930\u0940\u0915\u094d\u0937\u093e|exam", "i").test(r.title) ? "exam" : "event", startDate: r.startDate, endDate: r.endDate,
    teachingOff: r.teachingOff, campusOpen: r.campusOpen,
  }));

  /* ---- सेभ / सम्पादन ---- */
  const validate = (d: Draft): string | null => {
    if (!d.title.trim() && !d.titleEn.trim()) return tx("विषय (नेपाली वा अंग्रेजी) लेख्नुहोस्।", "Enter the topic name (Nepali or English).");
    if (!d.startDate) return tx("BS मिति छान्नुहोस्।", "Select the BS date.");
    if (d.multi && (!d.endDate || d.endDate < d.startDate)) return tx("अन्तिम मिति सुरुभन्दा पछि हुनुपर्छ।", "End date must be after the start date.");
    return null;
  };

  const save = async (): Promise<boolean> => {
    if (!modal || !orgId) return false;
    const err = validate(modal.draft);
    if (err) {
      toast.error(err);
      return false;
    }
    const d = modal.draft;
    const row = {
      title: d.title.trim() || d.titleEn.trim(),
      title_en: d.titleEn.trim() || null,
      notes: d.description.trim(),
      notes_en: d.descriptionEn.trim() || null,
      event_type: d.holiday ? "holiday" : "event",
      is_holiday: d.holiday,
      teaching_off: d.holiday,
      campus_open: d.campusOpen,
      is_active: d.active,
      start_date: d.startDate,
      end_date: d.multi && d.endDate ? d.endDate : null,
    };
    setBusy(true);
    const baseRow = {
      title: row.title,
      notes: row.notes,
      event_type: row.event_type,
      is_holiday: row.is_holiday,
      teaching_off: row.teaching_off,
      campus_open: row.campus_open,
      is_active: row.is_active,
      start_date: row.start_date,
      end_date: row.end_date,
    };
    const runSave = async () => {
      const res = modal.id
        ? await supabase.from("calendar_events").update(row).eq("id", modal.id)
        : await supabase.from("calendar_events").insert({ ...row, org_id: orgId });
      if (res.error && /title_en|notes_en|column/i.test(res.error.message)) {
        return modal.id
          ? supabase.from("calendar_events").update(baseRow).eq("id", modal.id)
          : supabase.from("calendar_events").insert({ ...baseRow, org_id: orgId });
      }
      return res;
    };
    const ok = await writeOp(runSave, modal.id ? tx("अपडेट भयो", "Updated") : tx("थपियो", "Added"));
    setBusy(false);
    if (ok) { window.dispatchEvent(new Event("shikshak:calendar-updated")); await load(); }
    return ok;
  };

  const toggleActive = async (r: EventRow) => {
    setBusy(true);
    await writeOp(() => supabase.from("calendar_events").update({ is_active: !r.isActive }).eq("id", r.id), r.isActive ? tx("निष्क्रिय गरियो", "Deactivated") : tx("सक्रिय गरियो", "Activated"));
    setBusy(false);
    window.dispatchEvent(new Event("shikshak:calendar-updated"));
    await load();
  };

  const remove = async (id: string) => {
    if (!confirm(tx("यो कार्यक्रम स्थायी रूपमा मेटाउने?", "Permanently delete this event?"))) return;
    setBusy(true);
    await writeOp(() => supabase.from("calendar_events").delete().eq("id", id), tx("मेटियो", "Deleted"));
    setBusy(false);
    setModal(null);
    await load();
  };

  const openEdit = (r: EventRow) =>
    setModal({
      id: r.id,
      draft: { title: r.title, titleEn: r.titleEn, description: r.description, descriptionEn: r.descriptionEn, startDate: r.startDate, multi: !!r.endDate && r.endDate !== r.startDate, endDate: r.endDate ?? "", holiday: r.teachingOff, campusOpen: r.campusOpen, active: r.isActive },
    });

  const bsLabel = (iso: string) => {
    const [y, m, d] = bsOf(iso);
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };

  const fmtRange = (r: EventRow) => (r.endDate && r.endDate !== r.startDate ? `${bsLabel(r.startDate)} → ${bsLabel(r.endDate)}` : bsLabel(r.startDate));
  const adLabel = (r: EventRow) => (r.endDate && r.endDate !== r.startDate ? `${r.startDate} → ${r.endDate}` : r.startDate);

  /* ---- फारम ---- */
  const form = (d: Draft, set: (nd: Draft) => void) => (
    <div className="space-y-5">
      <label className="flex items-center gap-3 text-sm font-medium text-slate-800">
        <input type="checkbox" className="h-4 w-4" checked={d.multi} onChange={(e) => set({ ...d, multi: e.target.checked, endDate: e.target.checked ? d.endDate : "" })} />
        {tx("धेरै दिन (मिति दायरा)", "Multiple days (date range)")}
      </label>
      <p className="-mt-3 helper">{tx("सुरु मितिदेखि अन्त्य मितिसम्म (जस्तै हिउँदे बिदा)।", "Covers every day from start to end date, e.g. winter vacation.")}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <BsDateInput label={tx("BS मिति *", "BS date *")} value={d.startDate} onChange={(iso) => set({ ...d, startDate: iso })} />
        {d.multi && <BsDateInput label={tx("अन्त्य मिति *", "End date *")} value={d.endDate} onChange={(iso) => set({ ...d, endDate: iso })} />}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-800">{tx("विषय (नेपाली) *", "Topic (Nepali) *")}</span>
          <input className="field h-10 text-base sm:text-sm" placeholder={tx("जस्तै: वार्षिक खेलकुद दिवस", "e.g. वार्षिक खेलकुद दिवस")} value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-800">{tx("विषय (अंग्रेजी)", "Topic (English)")}</span>
          <input className="field h-10 text-base sm:text-sm" placeholder={tx("जस्तै: Annual Sports Day", "e.g. Annual Sports Day")} value={d.titleEn} onChange={(e) => set({ ...d, titleEn: e.target.value })} />
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-800">{tx("विवरण (नेपाली)", "Description (Nepali)")}</span>
          <textarea className="field min-h-20 text-base sm:text-sm" placeholder={tx("यो कार्यक्रमको थप विवरण (वैकल्पिक)", "Optional Nepali notes")} value={d.description} onChange={(e) => set({ ...d, description: e.target.value })} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-800">{tx("विवरण (अंग्रेजी)", "Description (English)")}</span>
          <textarea className="field min-h-20 text-base sm:text-sm" placeholder={tx("अंग्रेजीमा थप विवरण (वैकल्पिक)", "Optional English notes about this event")} value={d.descriptionEn} onChange={(e) => set({ ...d, descriptionEn: e.target.value })} />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={`${CARD} flex cursor-pointer items-start gap-3 p-4`}>
          <input type="checkbox" className="mt-1 h-4 w-4" checked={d.holiday} onChange={(e) => set({ ...d, holiday: e.target.checked })} />
          <span>
            <span className="block text-sm font-semibold text-slate-900">{tx("बिदाको रूपमा चिन्ह लगाउनुहोस्", "Mark as holiday")}</span>
            <span className="block helper">{tx("त्यस दिन पठनपाठन बन्द हुन्छ", "No teaching on this day")}</span>
          </span>
        </label>
        <label className={`${CARD} flex cursor-pointer items-start gap-3 p-4`}>
          <input type="checkbox" className="mt-1 h-4 w-4" checked={d.active} onChange={(e) => set({ ...d, active: e.target.checked })} />
          <span>
            <span className="block text-sm font-semibold text-slate-900">{tx("सक्रिय", "Active")}</span>
            <span className="block helper">{tx("क्यालेन्डरमा देखिन्छ", "Visible on the calendar")}</span>
          </span>
        </label>
        <label className={`${CARD} flex cursor-pointer items-start gap-3 p-4 sm:col-span-2`}>
          <input type="checkbox" className="mt-1 h-4 w-4" checked={d.campusOpen} onChange={(e) => set({ ...d, campusOpen: e.target.checked })} />
          <span>
            <span className="block text-sm font-semibold text-slate-900">{tx("क्याम्पस कार्यालय खुला रहन्छ", "Campus office stays open")}</span>
            <span className="block helper">{tx("पठनपाठन बन्द भए पनि कार्यालय खुला हुन सक्छ (जस्तै दशैं/तिहार)", "Office can stay open even when classes are off (e.g. Dashain/Tihar)")}</span>
          </span>
        </label>
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* शीर्षक */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="page-title">{tx("वार्षिक भित्तेपात्रो", "Academic Calendar Events")}</h1>
          <p className="mt-1 text-sm text-slate-500">{tx("क्याम्पसका कार्यक्रम र बिदाहरू व्यवस्थित गर्नुहोस्।", "Manage school events and holidays.")}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-300 p-0.5 text-sm">
            <button type="button" onClick={() => setView("list")} className={`rounded-md px-3 py-1.5 ${view === "list" ? "bg-brand text-white" : "text-slate-600"}`}>{tx("सूची", "List")}</button>
            <button type="button" onClick={() => setView("calendar")} className={`rounded-md px-3 py-1.5 ${view === "calendar" ? "bg-brand text-white" : "text-slate-600"}`}>{tx("क्यालेन्डर", "Calendar")}</button>
          </div>
          {canEdit && (
            <button type="button" onClick={() => setModal({ id: null, draft: blank() })} className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-sm font-semibold text-white shadow-sm hover:opacity-90">
              <span aria-hidden="true">+</span>{tx("कार्यक्रम थप्नुहोस्", "Add Event")}
            </button>
          )}
        </div>
      </div>

      {view === "calendar" && (
        <div className={`${CARD} p-4 sm:p-6`}>
          <CalendarGrid events={calEvents} weeklyOff={weeklyOff} system={system} />
        </div>
      )}

      {view === "list" && (
        <>
          {/* फिल्टर */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">{tx("BS वर्ष", "BS Year")}</span>
              <select className={`${SEL} w-full`} value={fYear} onChange={(e) => setFYear(e.target.value)}>
                <option value="">{tx("सबै", "All")}</option>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">{tx("BS महिना", "BS Month")}</span>
              <select className={`${SEL} w-full`} value={fMonth} onChange={(e) => setFMonth(e.target.value)}>
                <option value="">{tx("सबै", "All")}</option>
                {BS_MONTHS.map((m, i) => <option key={m.en} value={i + 1}>{lang === "ne" ? m.ne : m.en}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">{tx("देखाउनुहोस्", "Show")}</span>
              <select className={`${SEL} w-full`} value={fShow} onChange={(e) => setFShow(e.target.value as typeof fShow)}>
                <option value="all">{tx("सबै", "All")}</option>
                <option value="holiday">{tx("बिदा", "Holiday")}</option>
                <option value="event">{tx("कार्यक्रम", "Event")}</option>
                <option value="active">{tx("सक्रिय", "Active")}</option>
                <option value="inactive">{tx("निष्क्रिय", "Inactive")}</option>
              </select>
            </label>
          </div>

          {loading && <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>}

          {/* डेस्कटप तालिका */}
          <div className={`${CARD} hidden md:block overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-brand text-left text-white">
                  <th className="px-3 py-2 font-semibold">#</th>
                  <th className="px-3 py-2 font-semibold">{tx("BS मिति", "BS Date")}</th>
                  <th className="px-3 py-2 font-semibold">{tx("AD मिति", "AD Date")}</th>
                  <th className="px-3 py-2 font-semibold">{tx("विषय", "Topic")}</th>
                  <th className="px-3 py-2 font-semibold">{tx("विवरण", "Description")}</th>
                  <th className="px-3 py-2 font-semibold">{tx("बिदा", "Holiday")}</th>
                  <th className="px-3 py-2 font-semibold">{tx("स्थिति", "Status")}</th>
                  <th className="px-3 py-2 text-right font-semibold">{tx("कार्य", "Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r, i) => (
                  <tr key={r.id} onDoubleClick={() => openEdit(r)} className={`border-t border-slate-100 ${i % 2 ? "bg-slate-50/60" : "bg-white"} hover:bg-slate-100/70 cursor-pointer`}>
                    <td className="px-3 py-2 text-slate-500">{i + 1}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">{fmtRange(r)}</td>
                    <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{adLabel(r)}</td>
                    <td className="px-3 py-2 text-slate-900">{pick(r.title, r.titleEn || null)}</td>
                    <td className="px-3 py-2 text-slate-600">{pick(r.description, r.descriptionEn || null) || "—"}</td>
                    <td className="px-3 py-2">
                      {r.teachingOff ? <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">{tx("बिदा", "Holiday")}</span> : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${r.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{r.isActive ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}</span>
                    </td>
                    <td className="px-3 py-2">
                      {canEdit && (
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => openEdit(r)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-white">{tx("सम्पादन", "Edit")}</button>
                          <button type="button" disabled={busy} onClick={() => void toggleActive(r)} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-white">{r.isActive ? tx("निष्क्रिय", "Deactivate") : tx("सक्रिय", "Activate")}</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!loading && visible.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500">{tx("कुनै कार्यक्रम भेटिएन।", "No events found.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* मोबाइल कार्ड */}
          <div className="space-y-3 md:hidden">
            {visible.map((r) => (
              <div key={r.id} className={`${CARD} p-4`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{pick(r.title, r.titleEn || null)}</div>
                    <div className="mt-0.5 helper">{fmtRange(r)} · {adLabel(r)}</div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${r.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{r.isActive ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}</span>
                </div>
                {pick(r.description, r.descriptionEn || null) && <p className="mt-2 text-sm text-slate-600">{pick(r.description, r.descriptionEn || null)}</p>}
                {canEdit && (
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => openEdit(r)} className="h-10 flex-1 rounded-lg border border-slate-300 text-sm font-medium">{tx("सम्पादन", "Edit")}</button>
                    <button type="button" disabled={busy} onClick={() => void toggleActive(r)} className="h-10 flex-1 rounded-lg border border-slate-300 text-sm font-medium">{r.isActive ? tx("निष्क्रिय", "Deactivate") : tx("सक्रिय", "Activate")}</button>
                  </div>
                )}
              </div>
            ))}
            {!loading && visible.length === 0 && <p className="text-center text-sm text-slate-500">{tx("कुनै कार्यक्रम भेटिएन।", "No events found.")}</p>}
          </div>
        </>
      )}

      {/* थप्ने / सम्पादन modal */}
      {modal && (
        <RecordModal
          open
          startInEdit
          title={modal.id ? tx("कार्यक्रम सम्पादन", "Edit Event") : tx("कार्यक्रम थप्नुहोस्", "Add Calendar Event")}
          onClose={() => setModal(null)}
          viewContent={<div />}
          editContent={
            <div className="space-y-6">
              {form(modal.draft, (nd) => setModal({ ...modal, draft: nd }))}
              {modal.id && (
                <div className="border-t border-slate-200 pt-4">
                  <button type="button" disabled={busy} onClick={() => modal.id && void remove(modal.id)} className="text-sm font-medium text-red-600 hover:underline">
                    {tx("यो कार्यक्रम मेटाउनुहोस्", "Delete this event")}
                  </button>
                </div>
              )}
            </div>
          }
          onSave={async () => {
            const ok = await save();
            if (ok) setModal(null);
            return ok;
          }}
          onCancel={() => setModal(null)}
        />
      )}
    </div>
  );
}
