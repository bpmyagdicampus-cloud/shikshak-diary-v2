import { useState } from "react";
import { toast } from "sonner";
import { Plus, Printer, FileText, FileSpreadsheet, Save, X } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { supabase } from "../../lib/supabase";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import { downloadWord, downloadExcel, printOrPdf, type ExportTable } from "../../lib/exporters";
import { useReportOrg } from "../reports/ReportLetterhead";
import { logAudit } from "../../lib/audit";
import { toggleRecordActive } from "../../lib/recordCrud";
import RecordActionsBar from "../common/RecordActionsBar";
import RecordDetailModal from "../common/RecordDetailModal";
import { useSupervision, type SupervisionRow } from "../../hooks/useSupervision";
import type { DeptOption } from "../../hooks/useDepartmentQaa";

const METHOD_KEYS = [
  { key: "lecture", ne: "व्याख्यान विधि", en: "Lecture method" },
  { key: "qa", ne: "प्रश्नोत्तर तथा अन्तरक्रिया", en: "Q&A / interaction" },
  { key: "group", ne: "समूह छलफल", en: "Group discussion" },
  { key: "ict", ne: "प्रविधि / PPT / प्रोजेक्टर", en: "ICT / PPT / projector" },
  { key: "practical", ne: "प्रयोगात्मक / समस्या समाधान", en: "Practical / problem solving" },
  { key: "case", ne: "केस स्टडी / प्रस्तुतीकरण", en: "Case study / presentation" },
];

const MATERIAL_KEYS = [
  { key: "board", ne: "सेतोपाटी / मार्कर", en: "Whiteboard / marker" },
  { key: "slides", ne: "स्लाइड / प्रोजेक्टर", en: "Slides / projector" },
  { key: "textbook", ne: "पाठ्यपुस्तक / सन्दर्भ", en: "Textbook / reference" },
  { key: "handout", ne: "कार्यपत्र / ह्यान्डआउट", en: "Worksheet / handout" },
];

export default function SupervisionPanel({ departments }: { departments: DeptOption[] }) {
  const { tx, lang, pick } = useT();
  const org = useReportOrg();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const sup = useSupervision();
  const canManage = can.campusAdmin || can.deptHead || can.superAdmin;

  const [subTab, setSubTab] = useState<"obs" | "review">("obs");
  const [busy, setBusy] = useState(false);

  // Observation form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<SupervisionRow | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [observedDate, setObservedDate] = useState(todayIso());
  const [teacherName, setTeacherName] = useState("");
  const [className, setClassName] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState("45 min");
  const [methods, setMethods] = useState<string[]>(["lecture", "qa"]);
  const [materials, setMaterials] = useState<string[]>(["board"]);
  const [strengths, setStrengths] = useState("");
  const [suggestions, setSuggestions] = useState("");
  const [overallRating, setOverallRating] = useState(4);

  // Monthly review form
  const [revDeptId, setRevDeptId] = useState("");
  const [periodKey, setPeriodKey] = useState(todayIso().slice(0, 7));
  const [summary, setSummary] = useState("");
  const [challenges, setChallenges] = useState("");
  const [actionPlan, setActionPlan] = useState("");

  const deptLabel = (id: string) => {
    const d = departments.find((x) => x.id === id);
    return d ? pick(d.name, d.nameEn) : "—";
  };

  const toggleItem = (list: string[], key: string, setList: (v: string[]) => void) => {
    setList(list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  };

  const resetObs = () => {
    setEditingId(null);
    setTeacherName("");
    setClassName("");
    setSubjectName("");
    setTopic("");
    setStrengths("");
    setSuggestions("");
    setOverallRating(4);
  };

  const startEditObs = (l: SupervisionRow) => {
    setEditingId(l.id);
    setDepartmentId(l.departmentId);
    setObservedDate(l.observedDate);
    setTeacherName(l.teacherName);
    setClassName(l.className);
    setSubjectName(l.subjectName);
    setTopic(l.topic);
    setDuration(l.duration);
    setMethods(l.methods);
    setMaterials(l.materials);
    setStrengths(l.strengths);
    setSuggestions(l.suggestions);
    setOverallRating(l.overallRating ?? 4);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submitObs = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDept = departmentId || departments[0]?.id || "";
    if (!targetDept || teacherName.trim().length < 2) {
      return toast.error(tx("विभाग र शिक्षकको नाम अनिवार्य छ।", "Department and teacher name are required."));
    }
    setBusy(true);
    if (editingId) {
      const { error } = await supabase
        .from("department_supervisions")
        .update({
          department_id: targetDept,
          observed_date: observedDate,
          teacher_name: teacherName.trim(),
          class_name: className.trim(),
          subject_name: subjectName.trim(),
          topic: topic.trim(),
          duration: duration.trim(),
          methods,
          materials,
          strengths: strengths.trim(),
          suggestions: suggestions.trim(),
          overall_rating: overallRating,
        })
        .eq("id", editingId);
      setBusy(false);
      if (error) toast.error(error.message);
      else { toast.success(tx("कक्षा अवलोकन अद्यावधिक भयो।", "Classroom observation updated.")); resetObs(); void sup.reload(); }
      return;
    }
    const err = await sup.addObservation({
      departmentId: targetDept,
      observedDate,
      teacherName,
      className,
      subjectName,
      topic,
      duration,
      methods,
      materials,
      assessments: [],
      punctuality: "punctual",
      timePacing: "balanced",
      discipline: "conducive",
      boardWork: "clear",
      strengths,
      suggestions,
      overallRating,
    });
    setBusy(false);
    if (err) toast.error(err);
    else {
      toast.success(tx("कक्षा अवलोकन अभिलेख सुरक्षित भयो।", "Classroom observation saved."));
      void logAudit({ action: "create", entityType: "department_supervision", summary: `Observed ${teacherName.trim().slice(0, 60)}` });
      resetObs();
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDept = revDeptId || departments[0]?.id || "";
    if (!targetDept || !periodKey.trim()) {
      return toast.error(tx("विभाग र अवधि अनिवार्य छ।", "Department and period are required."));
    }
    setBusy(true);
    const err = await sup.saveMonthlyReview({ departmentId: targetDept, periodKey, summary, challenges, actionPlan });
    setBusy(false);
    if (err) toast.error(err);
    else {
      toast.success(tx("मासिक समीक्षा सुरक्षित भयो।", "Monthly review saved."));
      setSummary(""); setChallenges(""); setActionPlan("");
    }
  };

  const exportTable = (): ExportTable => ({
    title: tx("विभागीय कक्षा सुपरिवेक्षण प्रतिवेदन", "Department Classroom Supervision Report"),
    campus: org ? pick(org.name, org.name_en) : campusName,
    campusAddress: org ? pick(org.address ?? "", org.address_en) : "",
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    lang,
    meta: [[tx("कुल अवलोकन", "Total observations"), String(sup.logs.length)]],
    headers: [tx("मिति", "Date"), tx("विभाग", "Department"), tx("शिक्षक", "Teacher"), tx("कक्षा / विषय", "Class / Subject"), tx("विषयवस्तु", "Topic"), tx("रेटिङ", "Rating"), tx("सुझाव", "Suggestions")],
    rows: sup.logs.map((l) => [displayDate(l.observedDate, datePref), deptLabel(l.departmentId), l.teacherName, `${l.className} ${l.subjectName}`.trim(), l.topic, l.overallRating ?? "—", l.suggestions]),
    signatures: [
      { role: tx("सुपरिवेक्षक", "Supervisor"), name: "" },
      { role: tx("विभागीय प्रमुख", "Department Head"), name: "" },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
  });

  if (!canManage) {
    return <div className="card text-sm text-slate-500">{tx("सुपरिवेक्षण र समीक्षा विवरण विभागीय प्रमुख र प्रशासनले मात्र हेर्न सक्छन्।", "Supervision and review records are accessible only to Department Heads and Administration.")}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button type="button" className={subTab === "obs" ? "btn-primary text-xs" : "btn-ghost text-xs"} onClick={() => setSubTab("obs")}>{tx("कक्षा अवलोकन", "Classroom observation")}</button>
          <button type="button" className={subTab === "review" ? "btn-primary text-xs" : "btn-ghost text-xs"} onClick={() => setSubTab("review")}>{tx("मासिक समीक्षा नोट", "Monthly review notes")}</button>
        </div>
        {subTab === "obs" && (
          <div className="flex gap-2">
            <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!sup.logs.length} onClick={() => downloadWord(exportTable(), "supervision-report")}><FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> MS Word</button>
            <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!sup.logs.length} onClick={() => downloadExcel(exportTable(), "supervision-report")}><FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Excel</button>
            <button type="button" className="btn btn-sm whitespace-nowrap" disabled={!sup.logs.length} onClick={() => printOrPdf(exportTable())}><Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट / PDF", "Print / PDF")}</button>
          </div>
        )}
      </div>

      {sup.error && <div className="card text-sm text-red-700">{sup.error}</div>}

      {subTab === "obs" && (
        <>
          <form onSubmit={submitObs} className="card space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold">{editingId ? tx("सुपरिवेक्षण अभिलेख सम्पादन", "Edit classroom observation") : tx("नयाँ कक्षा सुपरिवेक्षण अभिलेख", "New classroom observation")}</h3>
              {editingId && <button type="button" onClick={resetObs} className="btn-ghost text-xs"><X className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रद्द", "Cancel")}</button>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select className="field" required value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
              </select>
              <input className="field" type="date" required value={observedDate} onChange={(e) => setObservedDate(e.target.value)} />
              <input className="field" required placeholder={tx("शिक्षकको नाम", "Teacher name")} value={teacherName} onChange={(e) => setTeacherName(e.target.value)} />
              <input className="field" placeholder={tx("समयावधि (जस्तै 45 min)", "Duration")} value={duration} onChange={(e) => setDuration(e.target.value)} />
              <input className="field" placeholder={tx("कक्षा / सेमेस्टर", "Class / semester")} value={className} onChange={(e) => setClassName(e.target.value)} />
              <input className="field" placeholder={tx("विषय", "Subject")} value={subjectName} onChange={(e) => setSubjectName(e.target.value)} />
              <input className="field sm:col-span-2" placeholder={tx("पढाइएको शीर्षक", "Topic")} value={topic} onChange={(e) => setTopic(e.target.value)} />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600">{tx("शिक्षण विधिहरू", "Teaching methods")}</p>
              <div className="flex flex-wrap gap-2">
                {METHOD_KEYS.map((m) => (
                  <button key={m.key} type="button" onClick={() => toggleItem(methods, m.key, setMethods)} className={methods.includes(m.key) ? "btn-primary text-xs" : "btn-ghost text-xs"}>
                    {tx(m.ne, m.en)}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-600">{tx("शैक्षिक सामग्री", "Teaching materials")}</p>
              <div className="flex flex-wrap gap-2">
                {MATERIAL_KEYS.map((m) => (
                  <button key={m.key} type="button" onClick={() => toggleItem(materials, m.key, setMaterials)} className={materials.includes(m.key) ? "btn-primary text-xs" : "btn-ghost text-xs"}>
                    {tx(m.ne, m.en)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <textarea className="field min-h-20" placeholder={tx("सबल पक्षहरू", "Strengths")} value={strengths} onChange={(e) => setStrengths(e.target.value)} />
              <textarea className="field min-h-20" placeholder={tx("सुधारका सुझावहरू", "Suggestions for improvement")} value={suggestions} onChange={(e) => setSuggestions(e.target.value)} />
              <select className="field self-start" value={overallRating} onChange={(e) => setOverallRating(Number(e.target.value))}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}
              </select>
            </div>
            <button type="submit" disabled={busy} className="btn-primary">
              {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
              {editingId ? tx("अद्यावधिक गर्नुहोस्", "Save changes") : tx("अवलोकन सेभ गर्नुहोस्", "Save observation")}
            </button>
          </form>

          <div className="space-y-3">
            {sup.logs.map((l) => (
              <div key={l.id} className={`card space-y-1.5 ${!l.isActive ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">{l.teacherName} · <span className="text-sm font-normal text-slate-500">{l.className} {l.subjectName}</span></div>
                  <div className="flex items-center gap-2">
                    {!l.isActive && <span className="badge badge-warning">{tx("निष्क्रिय", "Inactive")}</span>}
                    <span className="badge badge-success">{l.overallRating ?? "—"} / 5</span>
                  </div>
                </div>
                <p className="text-xs text-slate-500">{deptLabel(l.departmentId)} · {displayDate(l.observedDate, datePref)} · {l.topic || "—"}</p>
                {l.strengths && <p className="text-sm"><strong>{tx("सबल पक्ष:", "Strengths:")}</strong> {l.strengths}</p>}
                {l.suggestions && <p className="text-sm"><strong>{tx("सुझाव:", "Suggestions:")}</strong> {l.suggestions}</p>}
                <div className="flex justify-end pt-1">
                  <RecordActionsBar
                    compact
                    onView={() => setViewing(l)}
                    onEdit={() => startEditObs(l)}
                    onToggleActive={async () => {
                      const err = await toggleRecordActive("department_supervisions", l.id, !l.isActive);
                      if (err) toast.error(err);
                      else { toast.success(!l.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void sup.reload(); }
                    }}
                    isActive={l.isActive}
                    onDelete={() => { if (window.confirm(tx("यो अभिलेख मेटाउने?", "Delete this observation?"))) void sup.removeObservation(l.id); }}
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {subTab === "review" && (
        <div className="space-y-6">
          <form onSubmit={submitReview} className="card space-y-3">
            <h3 className="text-base font-semibold">{tx("मासिक विभागीय समीक्षा नोट", "Monthly department review note")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <select className="field" required value={revDeptId} onChange={(e) => setRevDeptId(e.target.value)}>
                <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
              </select>
              <input className="field" required placeholder={tx("अवधि (जस्तै 2026-12 वा 2083-09)", "Period key")} value={periodKey} onChange={(e) => setPeriodKey(e.target.value)} />
              <textarea className="field sm:col-span-2 min-h-20" placeholder={tx("मासिक सारांश / उपलब्धि", "Monthly summary")} value={summary} onChange={(e) => setSummary(e.target.value)} />
              <textarea className="field min-h-20" placeholder={tx("चुनौतीहरू", "Challenges")} value={challenges} onChange={(e) => setChallenges(e.target.value)} />
              <textarea className="field min-h-20" placeholder={tx("आगामी कार्ययोजना", "Action plan")} value={actionPlan} onChange={(e) => setActionPlan(e.target.value)} />
            </div>
            <button type="submit" disabled={busy} className="btn-primary"><Plus className="h-4 w-4" aria-hidden="true" /> {tx("समीक्षा सेभ गर्नुहोस्", "Save review")}</button>
          </form>

          <div className="space-y-3">
            {sup.reviews.map((r) => (
              <div key={r.id} className="card space-y-1.5">
                <div className="font-semibold">{deptLabel(r.departmentId)} · {r.periodKey}</div>
                {r.summary && <p className="text-sm">{r.summary}</p>}
                {r.challenges && <p className="text-sm text-amber-700"><strong>{tx("चुनौती:", "Challenges:")}</strong> {r.challenges}</p>}
                {r.actionPlan && <p className="text-sm text-emerald-700"><strong>{tx("कार्ययोजना:", "Action plan:")}</strong> {r.actionPlan}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {viewing && (
        <RecordDetailModal
          title={viewing.teacherName}
          subtitle={`${deptLabel(viewing.departmentId)} · ${displayDate(viewing.observedDate, datePref)}`}
          isActive={viewing.isActive}
          fields={[
            { label: tx("विभाग", "Department"), value: deptLabel(viewing.departmentId) },
            { label: tx("मिति", "Date"), value: displayDate(viewing.observedDate, datePref) },
            { label: tx("कक्षा / विषय", "Class / Subject"), value: `${viewing.className} ${viewing.subjectName}`.trim() },
            { label: tx("शीर्षक", "Topic"), value: viewing.topic },
            { label: tx("समयावधि", "Duration"), value: viewing.duration },
            { label: tx("विधि", "Methods"), value: viewing.methods.join(", ") },
            { label: tx("सामग्री", "Materials"), value: viewing.materials.join(", ") },
            { label: tx("रेटिङ", "Rating"), value: `${viewing.overallRating ?? "—"} / 5` },
            { label: tx("सबल पक्ष", "Strengths"), value: viewing.strengths },
            { label: tx("सुझाव", "Suggestions"), value: viewing.suggestions },
          ]}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
