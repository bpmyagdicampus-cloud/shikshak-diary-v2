import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, Send, Users, Building2, GraduationCap, Calendar, Bell, CheckSquare } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { NoticeModalCard } from "../components/common/NoticePopupModal";
import RecordActionsBar from "../components/common/RecordActionsBar";
import {
  NOTICE_TYPE_META,
  useCampusNotices,
  type NoticeAudience,
  type NoticeFrequency,
  type NoticeType,
} from "../hooks/useCampusNotices";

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

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [noticeType, setNoticeType] = useState<NoticeType>("general");
  const [audience, setAudience] = useState<NoticeAudience>("all");
  const [targetDepartmentId, setTargetDepartmentId] = useState("");
  const [frequency, setFrequency] = useState<NoticeFrequency>("once");
  const [startsOn, setStartsOn] = useState(todayIso());
  const [endsOn, setEndsOn] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewNotice, setViewNotice] = useState<typeof notices.rows[number] | null>(null);
  const [busy, setBusy] = useState(false);

  const audienceText = (a: NoticeAudience) =>
    a === "students" ? tx("विद्यार्थीका लागि", "Students") : a === "department" ? tx("निश्चित विभाग", "Specific department") : tx("सबैका लागि", "Everyone");

  const freqText = (f: NoticeFrequency) =>
    f === "daily" ? tx("दिनमा एक पटक", "Once a day") : f === "always" ? tx("हरेक पटक", "Every time") : tx("एक पटक मात्र", "Once only");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return toast.error(tx("शीर्षक लेख्नुहोस्।", "Enter a notice title."));
    if (audience === "department" && !targetDepartmentId) {
      return toast.error(tx("कृपया विभाग छनोट गर्नुहोस्।", "Please select a department."));
    }
    setBusy(true);
    const payload = { title, body, noticeType, audience, targetDepartmentId, frequency, startsOn, endsOn, isActive };
    const err = editingId ? await notices.updateNotice(editingId, payload) : await notices.addNotice(payload);
    setBusy(false);
    if (err) toast.error(err);
    else {
      toast.success(editingId ? tx("सूचना अद्यावधिक भयो।", "Notice updated.") : tx("पप-अप सूचना प्रकाशित भयो।", "Popup notice published."));
      setEditingId(null);
      setTitle("");
      setBody("");
      setEndsOn("");
    }
  };

  return (
    <div className="space-y-6">
      {canManage && (
        <form onSubmit={submit} className="card space-y-5">
          <div>
            <h1 className="text-lg font-bold">{tx("पप-अप सूचना (Popup Notice)", "Popup Notice")}</h1>
            <p className="helper mt-1">{tx("सक्रिय सूचना लगइन गरेपछि छानिएका प्रयोगकर्तालाई स्क्रिनको बीचमा रंगीन कार्डका रूपमा देखिन्छ।", "Active notices pop up as a color-coded card for the selected audience when they open the app.")}</p>
          </div>

          {/* Title */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">{tx("शीर्षक · Title", "Title")}</label>
            <input className="field" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          {/* Content */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">{tx("सामग्री · Content", "Content")}</label>
            <textarea className="field min-h-28" required value={body} onChange={(e) => setBody(e.target.value)} />
          </div>

          {/* Notice Type */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">{tx("प्रकार · Type", "Type")}</label>
            <select className="field max-w-md" value={noticeType} onChange={(e) => setNoticeType(e.target.value as NoticeType)}>
              {(Object.keys(NOTICE_TYPE_META) as NoticeType[]).map((k) => (
                <option key={k} value={k}>{tx(NOTICE_TYPE_META[k].ne, NOTICE_TYPE_META[k].en)}</option>
              ))}
            </select>
          </div>

          {/* Audience radio cards */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">{tx("कसलाई देखाउने · Audience", "Audience")}</label>
            <div className="grid gap-3 md:grid-cols-3">
              {([
                { key: "all", ne: "सबैका लागि", en: "Everyone", Icon: Users },
                { key: "department", ne: "निश्चित विभागका लागि", en: "Specific department", Icon: Building2 },
                { key: "students", ne: "विद्यार्थीका लागि", en: "Students only", Icon: GraduationCap },
              ] as const).map(({ key, ne, en, Icon }) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium transition ${audience === key ? "border-indigo-600 bg-indigo-50/60 text-indigo-950" : "border-slate-200 hover:border-slate-300"}`}
                >
                  <input type="radio" name="audience" checked={audience === key} onChange={() => setAudience(key)} />
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tx(ne, en)}</span>
                </label>
              ))}
            </div>
            {audience === "department" && (
              <select className="field max-w-md" required value={targetDepartmentId} onChange={(e) => setTargetDepartmentId(e.target.value)}>
                <option value="">{tx("विभाग छनोट गर्नुहोस्…", "Select department…")}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>)}
              </select>
            )}
          </div>

          {/* Frequency radio cards */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600">{tx("कति पटक देखाउने · How often", "How often")}</label>
            <div className="grid gap-3 md:grid-cols-3">
              {([
                { key: "once", ne: "एक पटक मात्र", descNe: "बन्द गरेपछि फेरि देखिँदैन", en: "Once only", descEn: "Hidden after closing", Icon: CheckSquare },
                { key: "daily", ne: "दिनमा एक पटक", descNe: "बन्द गरे पनि भोलिपल्ट फेरि देखिन्छ", en: "Once a day", descEn: "Shows again next day", Icon: Calendar },
                { key: "always", ne: "हरेक पटक (एप खोल्दा/रिफ्रेस गर्दा)", descNe: "एडमिनले निष्क्रिय नगरेसम्म हरेक पटक देखिन्छ", en: "Every time", descEn: "Shows until deactivated", Icon: Bell },
              ] as const).map(({ key, ne, descNe, en, descEn, Icon }) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 transition ${frequency === key ? "border-indigo-600 bg-indigo-50/60" : "border-slate-200 hover:border-slate-300"}`}
                >
                  <input type="radio" name="frequency" className="mt-1" checked={frequency === key} onChange={() => setFrequency(key)} />
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" aria-hidden="true" />
                  <div>
                    <div className="text-sm font-medium">{tx(ne, en)}</div>
                    <div className="text-xs text-slate-500">{tx(descNe, descEn)}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Active & Date Range */}
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              {tx("सक्रिय (is_active)", "Active (is_active)")}
            </label>
            <input className="field max-w-[170px]" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            <input className="field max-w-[170px]" type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} title={tx("अन्तिम मिति (वैकल्पिक)", "End date (optional)")} />
          </div>

          {/* Buttons */}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800">
              <Send className="h-4 w-4" aria-hidden="true" /> {tx("प्रकाशित गर्नुहोस्", "Publish")}
            </button>
            <button
              type="button"
              disabled={!title.trim()}
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
            >
              <Eye className="h-4 w-4" aria-hidden="true" /> {tx("पूर्वावलोकन", "Preview")}
            </button>
          </div>
        </form>
      )}

      {/* Existing notices list */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold">{tx("प्रकाशित सूचनाहरू", "Existing notices")}</h2>
        {notices.error && <div className="card text-sm text-red-700">{notices.error}</div>}
        {notices.loading ? (
          <div className="card text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</div>
        ) : !notices.rows.length ? (
          <div className="card text-sm text-slate-500">{tx("अहिले कुनै सूचना छैन।", "No notices yet.")}</div>
        ) : (
          notices.rows.map((n) => {
            const meta = NOTICE_TYPE_META[n.noticeType] ?? NOTICE_TYPE_META.general;
            return (
              <div key={n.id} className="card flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full border px-2.5 py-0.5 font-medium ${meta.badgeClass}`}>{tx(meta.ne, meta.en)}</span>
                    <span className={`rounded-full px-2.5 py-0.5 font-medium ${n.isActive ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                      {n.isActive ? tx("Active", "Active") : tx("Inactive", "Inactive")}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">{audienceText(n.audience)}</span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{freqText(n.frequency)}</span>
                    <span className="text-slate-500">{displayDate(n.startsOn, datePref)}</span>
                  </div>
                  <div className="text-base font-semibold">{n.title}</div>
                  {n.body && <p className="text-xs text-slate-600 line-clamp-2">{n.body}</p>}
                </div>
                <RecordActionsBar
                  compact
                  onView={() => setViewNotice(n)}
                  onEdit={canManage ? () => {
                    setEditingId(n.id);
                    setTitle(n.title);
                    setBody(n.body);
                    setNoticeType(n.noticeType);
                    setAudience(n.audience);
                    setTargetDepartmentId(n.targetDepartmentId ?? "");
                    setFrequency(n.frequency);
                    setStartsOn(n.startsOn);
                    setEndsOn(n.endsOn ?? "");
                    setIsActive(n.isActive);
                    window.scrollTo({ top: 0, behavior: "smooth" });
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

      {/* Live preview modal */}
      {viewNotice && <NoticeModalCard notice={viewNotice} onClose={() => setViewNotice(null)} />}
      {previewOpen && (
        <NoticeModalCard
          notice={{ title: title || tx("नमुना शीर्षक", "Sample title"), body, noticeType, audience, startsOn }}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
