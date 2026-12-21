import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Award,
  BookOpenCheck,
  GraduationCap,
  Plus,
  Printer,
  Trash2,
  ExternalLink,
  X,
  Check,
  Star,
  FileText,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { useT } from "../lib/i18n";
import { asRows } from "../lib/crud";
import { todayIso } from "../lib/calendarDays";
import { displayDate, toNepaliDigits } from "../lib/dates";
import { downloadWord, printOrPdf, type ExportTable } from "../lib/exporters";
import { useReportOrg } from "../components/reports/ReportLetterhead";

type CpdCategory = "training" | "workshop" | "publication" | "research" | "supervision" | "award" | "self_eval";

interface CpdRow {
  id: string;
  org_id: string;
  user_id: string;
  teacher_name: string;
  category: CpdCategory;
  title: string;
  organizer_or_journal: string;
  record_date: string;
  hours_or_credits: number;
  score: number | null;
  certificate_url: string;
  notes: string;
}

const normalizeUrl = (raw: string) => {
  const s = raw.trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

export default function TeacherGrowth() {
  const { tx, lang, pick } = useT();
  const { profile, can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const org = useReportOrg();

  const [tab, setTab] = useState<"cpd" | "evaluation">("cpd");
  const [rows, setRows] = useState<CpdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sqlMissing, setSqlMissing] = useState(false);

  // CPD Form state
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState<CpdCategory>("training");
  const [title, setTitle] = useState("");
  const [organizer, setOrganizer] = useState("");
  const [recordDate, setRecordDate] = useState(todayIso());
  const [hours, setHours] = useState("6");
  const [certUrl, setCertUrl] = useState("");
  const [notes, setNotes] = useState("");

  // QAA 5-Criteria Self-Evaluation state (each out of 20 = total 100)
  const [evalScores, setEvalScores] = useState({
    planning: 17,
    engagement: 17,
    research: 15,
    institutional: 16,
    ethics: 18,
  });
  const [evalRemarks, setEvalRemarks] = useState("");

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));

  const load = useCallback(async () => {
    if (!orgId) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("teacher_cpd_records")
      .select("id,org_id,user_id,teacher_name,category,title,organizer_or_journal,record_date,hours_or_credits,score,certificate_url,notes")
      .eq("org_id", orgId)
      .order("record_date", { ascending: false })
      .limit(200);

    if (error) {
      setSqlMissing(true);
      setRows([]);
    } else {
      setSqlMissing(false);
      setRows(asRows<CpdRow>(data));
    }
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const catLabels: Record<CpdCategory, string> = {
    training: tx("तालिम (Training)", "Training"),
    workshop: tx("कार्यशाला / सेमिनार", "Workshop / Seminar"),
    publication: tx("जर्नल / प्रकाशन", "Journal / Publication"),
    research: tx("अनुसन्धान परियोजना", "Research Project"),
    supervision: tx("शोधपत्र सुपरिवेक्षण", "Thesis Supervision"),
    award: tx("सम्मान / पुरस्कार", "Award / Recognition"),
    self_eval: tx("वार्षिक मूल्याङ्कन", "Annual Evaluation"),
  };

  const cpdItems = useMemo(() => rows.filter((r) => r.category !== "self_eval"), [rows]);
  const evalItems = useMemo(() => rows.filter((r) => r.category === "self_eval"), [rows]);

  const totalHours = useMemo(
    () => cpdItems.reduce((sum, r) => sum + (Number(r.hours_or_credits) || 0), 0),
    [cpdItems]
  );
  const pubCount = useMemo(
    () => cpdItems.filter((r) => r.category === "publication" || r.category === "research").length,
    [cpdItems]
  );

  const totalEvalScore =
    evalScores.planning +
    evalScores.engagement +
    evalScores.research +
    evalScores.institutional +
    evalScores.ethics;

  const evalGrade =
    totalEvalScore >= 90 ? "A+" : totalEvalScore >= 80 ? "A" : totalEvalScore >= 70 ? "B+" : totalEvalScore >= 60 ? "B" : "C";

  const handleAddCpd = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !userId || !title.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("teacher_cpd_records").insert({
      org_id: orgId,
      user_id: userId,
      teacher_name: profile?.full_name || profile?.email || "",
      category,
      title: title.trim(),
      organizer_or_journal: organizer.trim(),
      record_date: recordDate,
      hours_or_credits: Number(hours) || 0,
      certificate_url: normalizeUrl(certUrl),
      notes: notes.trim(),
    });
    setBusy(false);

    if (error) {
      toast.error(tx("सेभ गर्न सकिएन (v34 SQL रन गर्नुहोस्)।", "Could not save (please run v34 SQL)."));
      return;
    }
    toast.success(tx("प्राज्ञिक विकास रेकर्ड सेभ भयो।", "CPD record saved."));
    setTitle("");
    setOrganizer("");
    setCertUrl("");
    setNotes("");
    setFormOpen(false);
    void load();
  };

  const handleSaveEvaluation = async () => {
    if (!orgId || !userId) return;
    setBusy(true);
    const { error } = await supabase.from("teacher_cpd_records").insert({
      org_id: orgId,
      user_id: userId,
      teacher_name: profile?.full_name || profile?.email || "",
      category: "self_eval",
      title: tx(`वार्षिक शिक्षक स्व-मूल्याङ्कन (${evalGrade})`, `Annual Teacher Self-Evaluation (${evalGrade})`),
      organizer_or_journal: tx("QAA मानक मूल्याङ्कन", "QAA Standard Rubric"),
      record_date: todayIso(),
      hours_or_credits: 0,
      score: totalEvalScore,
      notes: evalRemarks.trim() || `Plan:${evalScores.planning}, Engage:${evalScores.engagement}, Research:${evalScores.research}, Inst:${evalScores.institutional}, Ethics:${evalScores.ethics}`,
    });
    setBusy(false);
    if (error) {
      toast.error(tx("मूल्याङ्कन सेभ गर्न सकिएन (v34 SQL रन गर्नुहोस्)।", "Could not save evaluation (run v34 SQL)."));
      return;
    }
    toast.success(tx("वार्षिक शिक्षक मूल्याङ्कन सुरक्षित गरियो।", "Annual teacher evaluation saved."));
    setEvalRemarks("");
    void load();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("teacher_cpd_records").delete().eq("id", id);
    if (error) {
      toast.error(tx("मेटाउन सकिएन।", "Could not delete."));
      return;
    }
    setRows((prev) => prev.filter((x) => x.id !== id));
    toast.success(tx("रेकर्ड हटाइयो।", "Record deleted."));
  };

  const buildReport = (): ExportTable => ({
    title: tx("शिक्षक प्राज्ञिक विकास तथा मूल्याङ्कन प्रतिवेदन", "Teacher Academic Development & Evaluation Report"),
    campus: org ? pick(org.name, org.name_en) : "",
    campusAddress: org ? pick(org.address ?? "", org.address_en) : "",
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    lang,
    meta: [
      [tx("शिक्षकको नाम", "Teacher Name"), profile?.full_name || profile?.email || "—"],
      [tx("कुल तालिम/गतिविधि", "Total CPD Records"), fmtNum(cpdItems.length)],
      [tx("कुल घण्टा/क्रेडिट", "Total Hours/Credits"), fmtNum(totalHours)],
      [tx("प्रकाशन तथा अनुसन्धान", "Publications & Research"), fmtNum(pubCount)],
      [tx("प्रतिवेदन मिति", "Report Date"), displayDate(todayIso(), datePref)],
    ],
    headers: [
      tx("मिति", "Date"),
      tx("श्रेणी", "Category"),
      tx("शीर्षक", "Title"),
      tx("आयोजक / जर्नल", "Organizer / Journal"),
      tx("घण्टा / अङ्क", "Hours / Score"),
    ],
    rows: rows.map((r) => [
      displayDate(r.record_date, datePref),
      catLabels[r.category] ?? r.category,
      r.title,
      r.organizer_or_journal || "—",
      r.category === "self_eval" && r.score !== null ? `${fmtNum(r.score)}/100` : fmtNum(r.hours_or_credits),
    ]),
    signatures: [
      { role: tx("शिक्षकको हस्ताक्षर", "Teacher Signature"), name: profile?.full_name || "" },
      { role: tx("विभागीय प्रमुख", "Department Head"), name: "" },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
  });

  const criteriaList: { key: keyof typeof evalScores; label: string }[] = [
    { key: "planning", label: tx("१. पाठ योजना र नियमित कक्षा सञ्चालन (२० अङ्क)", "1. Lesson Planning & Regularity (20)") },
    { key: "engagement", label: tx("२. विद्यार्थी सहभागिता, मूल्याङ्कन र फिडब्याक (२० अङ्क)", "2. Student Engagement & Feedback (20)") },
    { key: "research", label: tx("३. अनुसन्धान, प्रकाशन र प्राज्ञिक विकास (२० अङ्क)", "3. Research, Publications & CPD (20)") },
    { key: "institutional", label: tx("४. विभागीय तथा क्याम्पस प्रशासनिक योगदान (२० अङ्क)", "4. Departmental & Campus Contribution (20)") },
    { key: "ethics", label: tx("५. व्यावसायिक आचरण, समयपालना र प्रविधि प्रयोग (२० अङ्क)", "5. Ethics, Punctuality & EdTech Use (20)") },
  ];

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="page-toolbar">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <GraduationCap className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("प्राज्ञिक विकास (CPD) र शिक्षक मूल्याङ्कन", "Academic Growth (CPD) & Evaluation")}
          </h1>
          <p className="helper mt-1">
            {tx("तालिम, अनुसन्धान, प्रकाशन, सुपरिवेक्षण र QAA मापदण्डअनुसार वार्षिक शिक्षक मूल्याङ्कन।", "Track trainings, research, publications, supervision & QAA teacher evaluation.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => downloadWord(buildReport(), "teacher-cpd-report")} className="btn-ghost btn-sm whitespace-nowrap">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Word
          </button>
          <button type="button" onClick={() => printOrPdf(buildReport())} className="btn-ghost btn-sm whitespace-nowrap">
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
          <button type="button" onClick={() => { setTab("cpd"); setFormOpen((v) => !v); }} className="btn btn-sm whitespace-nowrap">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("नयाँ रेकर्ड", "Add CPD")}
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">{tx("कुल CPD रेकर्ड", "Total CPD")}</p>
          <p className="mt-1 text-2xl font-bold text-indigo-700 num dark:text-indigo-300">{fmtNum(cpdItems.length)}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">{tx("तालिम घण्टा / क्रेडिट", "Training Hours")}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-700 num dark:text-emerald-300">{fmtNum(totalHours)}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">{tx("अनुसन्धान र प्रकाशन", "Research & Pubs")}</p>
          <p className="mt-1 text-2xl font-bold text-violet-700 num dark:text-violet-300">{fmtNum(pubCount)}</p>
        </div>
        <div className="card p-3.5">
          <p className="text-xs text-slate-500">{tx("मूल्याङ्कन अङ्क", "Latest Score")}</p>
          <p className="mt-1 text-2xl font-bold text-amber-700 num dark:text-amber-300">
            {evalItems[0]?.score != null ? `${fmtNum(evalItems[0].score)}%` : `${fmtNum(totalEvalScore)}%`}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="tab-bar border-b border-slate-200 pb-2 dark:border-slate-800">
        <button type="button" onClick={() => setTab("cpd")} className={tab === "cpd" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}>
          <Award className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("तालिम, रिसर्च र प्रकाशन", "CPD & Publications")}
        </button>
        <button type="button" onClick={() => setTab("evaluation")} className={tab === "evaluation" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}>
          <Star className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("वार्षिक शिक्षक मूल्याङ्कन (QAA)", "Annual QAA Evaluation")}
        </button>
      </div>

      {sqlMissing && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
          {tx("प्राज्ञिक विकास पोर्टफोलियो सक्रिय गर्न Supabase SQL Editor मा v34 migration (20261222000016_v34_resources_and_cpd_portfolio.sql) रन गर्नुहोस्।", "Run the v34 SQL migration (20261222000016_v34_resources_and_cpd_portfolio.sql) in Supabase SQL Editor to activate the CPD Portfolio.")}
        </div>
      )}

      {tab === "cpd" ? (
        <div className="space-y-4">
          {formOpen && (
            <form onSubmit={handleAddCpd} className="card space-y-4 border-indigo-200/80 dark:border-indigo-900">
              <div className="flex items-center justify-between">
                <h2 className="section-title">{tx("नयाँ प्राज्ञिक विकास (CPD) रेकर्ड", "New CPD / Academic Record")}</h2>
                <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-slate-600" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="form-grid">
                <div>
                  <label className="field-label">{tx("श्रेणी", "Category")}</label>
                  <select className="field" value={category} onChange={(e) => setCategory(e.target.value as CpdCategory)}>
                    {(["training", "workshop", "publication", "research", "supervision", "award"] as CpdCategory[]).map((k) => (
                      <option key={k} value={k}>{catLabels[k]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">{tx("शीर्षक *", "Title *")}</label>
                  <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder={tx("जस्तै: Research Methodology Workshop", "e.g. Research Methodology Workshop")} />
                </div>
                <div>
                  <label className="field-label">{tx("आयोजक / जर्नलको नाम", "Organizer / Journal")}</label>
                  <input className="field" value={organizer} onChange={(e) => setOrganizer(e.target.value)} placeholder={tx("जस्तै: UGC Nepal / MMC Journal", "e.g. UGC Nepal / MMC Journal")} />
                </div>
                <div>
                  <label className="field-label">{tx("मिति", "Date")}</label>
                  <input type="date" className="field" value={recordDate} onChange={(e) => setRecordDate(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">{tx("घण्टा / क्रेडिट", "Hours / Credits")}</label>
                  <input type="number" min={0} step="0.5" className="field" value={hours} onChange={(e) => setHours(e.target.value)} />
                </div>
                <div>
                  <label className="field-label">{tx("प्रमाणपत्र / लेखको लिंक", "Certificate / Paper URL")}</label>
                  <input type="url" className="field" value={certUrl} onChange={(e) => setCertUrl(e.target.value)} placeholder="https://..." />
                </div>
              </div>
              <div>
                <label className="field-label">{tx("टिप्पणी", "Notes")}</label>
                <textarea className="field min-h-[64px]" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="form-actions">
                <button type="button" onClick={() => setFormOpen(false)} className="btn-ghost" disabled={busy}>{tx("रद्द", "Cancel")}</button>
                <button type="submit" className="btn" disabled={busy}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {tx("सेभ गर्नुहोस्", "Save")}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="card space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14 rounded-lg" />)}</div>
          ) : cpdItems.length === 0 ? (
            <div className="card py-10 text-center text-sm text-slate-500">
              {tx("अहिलेसम्म कुनै तालिम वा प्रकाशन रेकर्ड थपिएको छैन।", "No CPD or publication records added yet.")}
            </div>
          ) : (
            <div className="list-card">
              {cpdItems.map((r) => (
                <div key={r.id} className="list-row">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="badge badge-neutral">{catLabels[r.category]}</span>
                      <span className="text-xs text-slate-500 num">{displayDate(r.record_date, datePref)}</span>
                      {r.hours_or_credits > 0 && (
                        <span className="badge badge-success num">{fmtNum(r.hours_or_credits)} {tx("घण्टा", "hrs")}</span>
                      )}
                    </div>
                    <p className="mt-1 font-bold text-slate-900 dark:text-slate-100">{r.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {[r.organizer_or_journal, r.teacher_name].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {r.certificate_url && (
                      <a href={r.certificate_url} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm">
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx("प्रमाणपत्र", "Certificate")}
                      </a>
                    )}
                    {(r.user_id === userId || can.campusAdmin || can.superAdmin) && (
                      <button type="button" onClick={() => void handleDelete(r.id)} className="btn-danger btn-sm" aria-label={tx("मेटाउनुहोस्", "Delete")}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="card space-y-4 lg:col-span-7">
            <div className="flex items-center justify-between">
              <h2 className="section-title flex items-center gap-2">
                <BookOpenCheck className="h-5 w-5 text-indigo-600" aria-hidden="true" />
                {tx("QAA शिक्षक स्व-मूल्याङ्कन फाराम", "QAA Teacher Self-Evaluation")}
              </h2>
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-bold text-indigo-700 num dark:bg-indigo-950 dark:text-indigo-200">
                {fmtNum(totalEvalScore)} / 100 ({evalGrade})
              </span>
            </div>

            <div className="space-y-3">
              {criteriaList.map((c) => (
                <div key={c.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>{c.label}</span>
                    <span className="num text-indigo-700 dark:text-indigo-300">{fmtNum(evalScores[c.key])} / 20</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    value={evalScores[c.key]}
                    onChange={(e) => setEvalScores((prev) => ({ ...prev, [c.key]: Number(e.target.value) }))}
                    className="w-full accent-indigo-600"
                  />
                </div>
              ))}
            </div>

            <div>
              <label className="field-label">{tx("मुख्य उपलब्धि र आगामी सुधार योजना", "Key achievements & improvement goals")}</label>
              <textarea
                className="field min-h-[76px]"
                value={evalRemarks}
                onChange={(e) => setEvalRemarks(e.target.value)}
                placeholder={tx("यस शैक्षिक वर्षका मुख्य उपलब्धिहरू लेख्नुहोस्...", "Summarize key achievements for this academic year...")}
              />
            </div>

            <div className="form-actions">
              <button type="button" onClick={() => void handleSaveEvaluation()} disabled={busy} className="btn">
                <Check className="h-4 w-4" aria-hidden="true" />
                {tx("मूल्याङ्कन सेभ गर्नुहोस्", "Save Evaluation")}
              </button>
            </div>
          </div>

          <div className="card space-y-3 lg:col-span-5">
            <h3 className="section-title">{tx("सुरक्षित मूल्याङ्कन अभिलेख", "Saved Evaluation History")}</h3>
            {evalItems.length === 0 ? (
              <p className="text-xs text-slate-500">{tx("अहिलेसम्म कुनै मूल्याङ्कन सेभ गरिएको छैन।", "No evaluations saved yet.")}</p>
            ) : (
              <div className="list-card">
                {evalItems.map((ev) => (
                  <div key={ev.id} className="list-row">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{ev.title}</p>
                      <p className="text-xs text-slate-500 num">{displayDate(ev.record_date, datePref)} · {ev.teacher_name}</p>
                      {ev.notes && <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{ev.notes}</p>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="badge badge-success num">{fmtNum(ev.score ?? 0)}%</span>
                      {(ev.user_id === userId || can.campusAdmin || can.superAdmin) && (
                        <button type="button" onClick={() => void handleDelete(ev.id)} className="btn-danger btn-sm" aria-label={tx("मेटाउनुहोस्", "Delete")}>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
