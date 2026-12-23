import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Eye, Plus, Users, Building2, GraduationCap, Calendar, Bell, CheckSquare } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { NoticeModalCard } from "../components/common/NoticePopupModal";
import RecordActionsBar from "../components/common/RecordActionsBar";
import RecordModal from "../components/common/RecordModal";
import DateField from "../components/common/DateField";
import { usePersistedModal } from "../hooks/usePersistedModal";
import {
  NOTICE_TYPE_META,
  useCampusNotices,
  type NoticeAudience,
  type NoticeFrequency,
  type NoticeType,
} from "../hooks/useCampusNotices";

interface NoticeDraft {
  editingId: string | null;
  title: string;
  body: string;
  noticeType: NoticeType;
  audience: NoticeAudience;
  targetDepartmentId: string;
  frequency: NoticeFrequency;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
}

const blankNoticeDraft = (): NoticeDraft => ({
  editingId: null,
  title: "",
  body: "",
  noticeType: "general",
  audience: "all",
  targetDepartmentId: "",
  frequency: "once",
  startsOn: todayIso(),
  endsOn: "",
  isActive: true,
});

const isNewNoticeDraft = (d: NoticeDraft) => d.editingId === null;

export default function Notices() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const notices = useCampusNotices();
  const canManage = can.campusAdmin || can.superAdmin;

  const [departments, setDepartments] = useState<{ id: string; name: string; name_en: string | null }[]>([]);
  useEffect(() => {
    if (!orgId) return;
    supabase.from("departments").select("id,name,name_en").eq("org_id", orgId).is("archived_at", null).order("name")
      .then(({ data }) => setDepartments(asRows(data)));
  }, [orgId]);

  const [draft, setDraft] = useState<NoticeDraft | null>(null);
  usePersistedModal<NoticeDraft>("notices:form", draft, setDraft, isNewNoticeDraft);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [viewNotice, setViewNotice] = useState<typeof notices.rows[number] | null>(null);
  const [busy, setBusy] = useState(false);

  const isDirty = useMemo(() => {
    if (!draft) return false;
    return Boolean(draft.title.trim() || draft.body.trim() || draft.endsOn);
  }, [draft]);

  const audienceText = (a: NoticeAudience) =>
    a === "students" ? tx("विद्यार्थीका लागि", "Students") : a === "department" ? tx("निश्चित विभाग", "Specific department") : tx("सबैका लागि", "Everyone");

  const freqText = (f: NoticeFrequency) =>
    f === "daily" ? tx("दिनमा एक पटक", "Once a day") : f === "always" ? tx("हरेक पटक", "Every time") : tx("एक पटक मात्र", "Once only");

  const handleSave = async (): Promise<boolean> => {
    if (!draft) return false;
    if (draft.title.trim().length < 2) {
      toast.error(tx("शीर्षक लेख्नुहोस्।", "Enter a notice title."));
      return false;
    }
    if (draft.audience === "department" && !draft.targetDepartmentId) {
      toast.error(tx("कृपया विभाग छनोट गर्नुहोस्।", "Please select a department."));
      return false;
    }
    setBusy(true);
    const payload = {
      title: draft.title,
      body: draft.body,
      noticeType: draft.noticeType,
      audience: draft.audience,
      targetDepartmentId: draft.targetDepartmentId,
      frequency: draft.frequency,
      startsOn: draft.startsOn,
      endsOn: draft.endsOn,
      isActive: draft.isActive,
    };
    const err = draft.editingId ? await notices.updateNotice(draft.editingId, payload) : await notices.addNotice(payload);
    setBusy(false);
    if (err) {
      toast.error(err);
      return false;
    }
    toast.success(draft.editingId ? tx("सूचना अद्यावधिक भयो।", "Notice updated.") : tx("पप-अप सूचना प्रकाशित भयो।", "Popup notice published."));
    setDraft(null);
    return true;
  };

  const handleCancel = () => {
    setDraft(null);
    toast.info(tx("सूचना फाराम रद्द गरियो।", "Notice form cancelled."));
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="page-toolbar">
        <div>
          <h1 className="page-title flex items-center gap-2 text-lg sm:text-xl">
            <Bell className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("पप-अप सूचना (Popup Notice)", "Popup Notices")}
          </h1>
          <p className="helper mt-0.5 text-xs sm:text-[13px]">
            {tx("सक्रिय सूचना लगइन गरेपछि छानिएका प्रयोगकर्तालाई स्क्रिनको बीचमा रंगीन कार्डका रूपमा देखिन्छ।", "Active notices pop up as a color-coded card for the selected audience when they open the app.")}
          </p>
        </div>
        {canManage && (
          <button type="button" onClick={() => setDraft(blankNoticeDraft())} className="btn btn-sm h-9 whitespace-nowrap">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("नयाँ सूचना", "New Notice")}
          </button>
        )}
      </div>

      {/* Existing notices list (shown first by default) */}
      <div className="space-y-3">
        {notices.error && <div className="card text-sm text-red-700">{notices.error}</div>}
        {notices.loading ? (
          <div className="card space-y-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-lg" />)}</div>
        ) : !notices.rows.length ? (
          <div className="card py-12 text-center text-sm text-slate-500">
            {tx("अहिलेसम्म कुनै सूचना प्रकाशित गरिएको छैन। माथिको New Notice बटनबाट थप्नुहोस्।", "No notices published yet. Click New Notice above to create one.")}
          </div>
        ) : (
          notices.rows.map((n) => {
            const meta = NOTICE_TYPE_META[n.noticeType] ?? NOTICE_TYPE_META.general;
            return (
              <div key={n.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full border px-2.5 py-0.5 font-medium ${meta.badgeClass}`}>{tx(meta.ne, meta.en)}</span>
                    <span className={`rounded-full px-2.5 py-0.5 font-medium ${n.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                      {n.isActive ? tx("Active", "Active") : tx("Inactive", "Inactive")}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">{audienceText(n.audience)}</span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{freqText(n.frequency)}</span>
                    <span className="text-slate-500 num">
                      {displayDate(n.startsOn, datePref)}
                      {n.endsOn ? ` → ${displayDate(n.endsOn, datePref)}` : ""}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">{n.title}</div>
                  {n.body && <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{n.body}</p>}
                </div>
                <RecordActionsBar
                  compact
                  onView={() => setViewNotice(n)}
                  onEdit={canManage ? () => {
                    setDraft({
                      editingId: n.id,
                      title: n.title,
                      body: n.body,
                      noticeType: n.noticeType,
                      audience: n.audience,
                      targetDepartmentId: n.targetDepartmentId ?? "",
                      frequency: n.frequency,
                      startsOn: n.startsOn,
                      endsOn: n.endsOn ?? "",
                      isActive: n.isActive,
                    });
                  } : undefined}
                  isActive={n.isActive}
                  onToggleActive={canManage ? () => void notices.toggleNotice(n.id, !n.isActive) : undefined}
                  onDelete={canManage ? () => { if (window.confirm(tx("यो सूचना मेटाउने?", "Delete this notice?"))) void notices.removeNotice(n.id); } : undefined}
                />
              </div>
            );
          })
        )}
      </div>

      {/* New / Edit Notice Modal (Students global RecordModal standard + BS DateField) */}
      {canManage && draft && (
        <RecordModal
          open={Boolean(draft)}
          startInEdit
          dirty={isDirty}
          saving={busy}
          title={draft.editingId ? tx("सूचना सम्पादन", "Edit Popup Notice") : tx("नयाँ पप-अप सूचना", "New Popup Notice")}
          breadcrumb={tx("सूचना बोर्ड / पप-अप सूचना", "Notices / Popup Notice")}
          saveLabel={draft.editingId ? tx("अद्यावधिक गर्नुहोस्", "Update") : tx("प्रकाशित गर्नुहोस्", "Publish")}
          cancelLabel={tx("रद्द", "Cancel")}
          onClose={handleCancel}
          onCancel={handleCancel}
          onSave={handleSave}
          viewContent={<div />}
          editContent={
            <div className="space-y-4">
              {/* Title */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शीर्षक *", "Title *")}</label>
                <input className="field h-9 text-sm" required value={draft.title} onChange={(e) => setDraft((p) => (p ? { ...p, title: e.target.value } : p))} />
              </div>

              {/* Content */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("सामग्री *", "Content *")}</label>
                <textarea className="field min-h-28 text-sm" required value={draft.body} onChange={(e) => setDraft((p) => (p ? { ...p, body: e.target.value } : p))} />
              </div>

              {/* Notice Type */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("प्रकार", "Type")}</label>
                <select className="field h-9 max-w-md text-sm" value={draft.noticeType} onChange={(e) => setDraft((p) => (p ? { ...p, noticeType: e.target.value as NoticeType } : p))}>
                  {(Object.keys(NOTICE_TYPE_META) as NoticeType[]).map((k) => (
                    <option key={k} value={k}>{tx(NOTICE_TYPE_META[k].ne, NOTICE_TYPE_META[k].en)}</option>
                  ))}
                </select>
              </div>

              {/* Audience radio cards */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("कसलाई देखाउने", "Audience")}</label>
                <div className="grid gap-2.5 md:grid-cols-3">
                  {([
                    { key: "all", ne: "सबैका लागि", en: "Everyone", Icon: Users },
                    { key: "department", ne: "निश्चित विभागका लागि", en: "Specific department", Icon: Building2 },
                    { key: "students", ne: "विद्यार्थीका लागि", en: "Students only", Icon: GraduationCap },
                  ] as const).map(({ key, ne, en, Icon }) => (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm font-medium transition ${draft.audience === key ? "border-indigo-600 bg-indigo-50/60 text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-100" : "border-slate-200 hover:border-slate-300 dark:border-slate-700"}`}
                    >
                      <input type="radio" name="audience" checked={draft.audience === key} onChange={() => setDraft((p) => (p ? { ...p, audience: key } : p))} />
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{tx(ne, en)}</span>
                    </label>
                  ))}
                </div>
                {draft.audience === "department" && (
                  <select className="field h-9 max-w-md text-sm" required value={draft.targetDepartmentId} onChange={(e) => setDraft((p) => (p ? { ...p, targetDepartmentId: e.target.value } : p))}>
                    <option value="">{tx("विभाग छनोट गर्नुहोस्…", "Select department…")}</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>)}
                  </select>
                )}
              </div>

              {/* Frequency radio cards */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("कति पटक देखाउने", "How often")}</label>
                <div className="grid gap-2.5 md:grid-cols-3">
                  {([
                    { key: "once", ne: "एक पटक मात्र", descNe: "बन्द गरेपछि फेरि देखिँदैन", en: "Once only", descEn: "Hidden after closing", Icon: CheckSquare },
                    { key: "daily", ne: "दिनमा एक पटक", descNe: "बन्द गरे पनि भोलिपल्ट फेरि देखिन्छ", en: "Once a day", descEn: "Shows again next day", Icon: Calendar },
                    { key: "always", ne: "हरेक पटक", descNe: "निष्क्रिय नगरेसम्म हरेक पटक देखिन्छ", en: "Every time", descEn: "Shows until deactivated", Icon: Bell },
                  ] as const).map(({ key, ne, descNe, en, descEn, Icon }) => (
                    <label
                      key={key}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${draft.frequency === key ? "border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/40" : "border-slate-200 hover:border-slate-300 dark:border-slate-700"}`}
                    >
                      <input type="radio" name="frequency" className="mt-1" checked={draft.frequency === key} onChange={() => setDraft((p) => (p ? { ...p, frequency: key } : p))} />
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-medium">{tx(ne, en)}</div>
                        <div className="text-xs text-slate-500">{tx(descNe, descEn)}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Active & BS Date Range + Preview */}
              <div className="grid grid-cols-1 items-end gap-3.5 sm:grid-cols-3">
                <DateField
                  label={tx("सुरु मिति (BS)", "Start Date (BS)")}
                  value={draft.startsOn}
                  onChange={(iso) => setDraft((p) => (p ? { ...p, startsOn: iso } : p))}
                />
                <DateField
                  label={tx("अन्तिम मिति (BS, वैकल्पिक)", "End Date (BS, optional)")}
                  value={draft.endsOn}
                  onChange={(iso) => setDraft((p) => (p ? { ...p, endsOn: iso } : p))}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft((p) => (p ? { ...p, isActive: e.target.checked } : p))} />
                    {tx("सक्रिय", "Active")}
                  </label>
                  <button
                    type="button"
                    disabled={!draft.title.trim()}
                    onClick={() => setPreviewOpen(true)}
                    className="btn-ghost btn-sm h-9 whitespace-nowrap border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" /> {tx("पूर्वावलोकन", "Preview")}
                  </button>
                </div>
              </div>
            </div>
          }
        />
      )}

      {/* Live preview modal */}
      {viewNotice && <NoticeModalCard notice={viewNotice} onClose={() => setViewNotice(null)} />}
      {previewOpen && draft && (
        <NoticeModalCard
          notice={{ title: draft.title || tx("नमुना शीर्षक", "Sample title"), body: draft.body, noticeType: draft.noticeType, audience: draft.audience, startsOn: draft.startsOn }}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
