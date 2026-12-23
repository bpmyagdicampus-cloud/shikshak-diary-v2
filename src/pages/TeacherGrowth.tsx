import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Award,
  BarChart3,
  BookOpenCheck,
  Check,
  ClipboardList,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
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
import { usePersistedModal } from "../hooks/usePersistedModal";
import RecordModal from "../components/common/RecordModal";
import Teacher360Panel from "../components/growth/Teacher360Panel";

type CpdCategory = "training" | "workshop" | "publication" | "research" | "supervision" | "award" | "self_eval";
type GrowthTab = "cpd" | "self-eval" | "eval-360";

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

interface CpdDraft {
  category: CpdCategory;
  title: string;
  organizer: string;
  recordDate: string;
  hours: string;
  certUrl: string;
  notes: string;
}

const blankCpdDraft = (): CpdDraft => ({
  category: "training",
  title: "",
  organizer: "",
  recordDate: todayIso(),
  hours: "6",
  certUrl: "",
  notes: "",
});

const DEFAULT_EVAL = {
  planning: 17,
  engagement: 17,
  research: 15,
  institutional: 16,
  ethics: 18,
};

const normalizeUrl = (raw: string) => {
  const s = raw.trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

const isPersistable = () => true;

/**
 * Teacher Growth (v46):
 * - Driven by ?tab=cpd | ?tab=self-eval | ?tab=eval-360 from Shell nested flyout submenu (Students pattern)
 * - Renamed "Annual QAA Evaluation" -> "Annual Self Evaluation"
 * - Add CPD uses global RecordModal (fixed header, scrollable body, fixed footer, amber Close Form confirm) + persisted draft
 * - Uniform Students KPI strip, royal-blue sticky table header, font sizes & spacing
 */
export default function TeacherGrowth() {
  const { tx, lang, pick } = useT();
  const { profile, can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const org = useReportOrg();

  const [params] = useSearchParams();
  const rawTab = params.get("tab") as GrowthTab | null;
  const activeTab: GrowthTab =
    rawTab === "self-eval" || rawTab === "eval-360" || rawTab === "cpd" ? rawTab : "cpd";

  const [rows, setRows] = useState<CpdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sqlMissing, setSqlMissing] = useState(false);

  // Add CPD modal state (persisted across menus just like Students Add Student)
  const [cpdDraft, setCpdDraft] = useState<CpdDraft | null>(null);
  usePersistedModal("growth:cpd-form", cpdDraft, setCpdDraft, isPersistable);
  const [busy, setBusy] = useState(false);

  const cpdDirty = useMemo(() => {
    if (!cpdDraft) return false;
    return Boolean(
      cpdDraft.title.trim() ||
        cpdDraft.organizer.trim() ||
        cpdDraft.certUrl.trim() ||
        cpdDraft.notes.trim() ||
        cpdDraft.category !== "training",
    );
  }, [cpdDraft]);

  // Annual Self Evaluation state
  const [evalScores, setEvalScores] = useState(DEFAULT_EVAL);
  const [evalRemarks, setEvalRemarks] = useState("");
  const [confirmEvalReset, setConfirmEvalReset] = useState(false);
  const evalDirty = useMemo(
    () => JSON.stringify(evalScores) !== JSON.stringify(DEFAULT_EVAL) || evalRemarks.trim().length > 0,
    [evalScores, evalRemarks],
  );

  const fmtNum = (n: number | string) => (lang === "ne" ? toNepaliDigits(n) : String(n));

  const load = useCallback(async () => {
    if (!orgId) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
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
    } catch {
      setSqlMissing(true);
      setRows([]);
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
    self_eval: tx("वार्षिक स्व-मूल्याङ्कन", "Annual Self Evaluation"),
  };

  const cpdItems = useMemo(() => rows.filter((r) => r.category !== "self_eval"), [rows]);
  const evalItems = useMemo(() => rows.filter((r) => r.category === "self_eval"), [rows]);

  const totalHours = useMemo(
    () => cpdItems.reduce((sum, r) => sum + (Number(r.hours_or_credits) || 0), 0),
    [cpdItems],
  );
  const pubCount = useMemo(
    () => cpdItems.filter((r) => r.category === "publication" || r.category === "research").length,
    [cpdItems],
  );

  const totalEvalScore =
    evalScores.planning +
    evalScores.engagement +
    evalScores.research +
    evalScores.institutional +
    evalScores.ethics;

  const evalGrade =
    totalEvalScore >= 90 ? "A+" : totalEvalScore >= 80 ? "A" : totalEvalScore >= 70 ? "B+" : totalEvalScore >= 60 ? "B" : "C";

  const handleSaveCpd = async (): Promise<boolean> => {
    if (!orgId || !userId || !cpdDraft) return false;
    if (!cpdDraft.title.trim()) {
      toast.error(tx("कृपया शीर्षक लेख्नुहोस्।", "Please enter a title."));
      return false;
    }
    setBusy(true);
    const { error } = await supabase.from("teacher_cpd_records").insert({
      org_id: orgId,
      user_id: userId,
      teacher_name: profile?.full_name || profile?.email || "",
      category: cpdDraft.category,
      title: cpdDraft.title.trim(),
      organizer_or_journal: cpdDraft.organizer.trim(),
      record_date: cpdDraft.recordDate,
      hours_or_credits: Number(cpdDraft.hours) || 0,
      certificate_url: normalizeUrl(cpdDraft.certUrl),
      notes: cpdDraft.notes.trim(),
    });
    setBusy(false);

    if (error) {
      toast.error(tx("सेभ गर्न सकिएन (v34 SQL रन गर्नुहोस्)।", "Could not save (please run v34 SQL)."));
      return false;
    }
    toast.success(tx("प्राज्ञिक विकास रेकर्ड सफलतापूर्वक सेभ भयो।", "CPD record saved successfully."));
    setCpdDraft(null);
    void load();
    return true;
  };

  const handleCancelCpd = () => {
    setCpdDraft(null);
    toast.info(tx("फाराम रद्द गरियो।", "Form cancelled."));
  };

  const handleSaveEvaluation = async () => {
    if (!orgId || !userId) return;
    setBusy(true);
    const { error } = await supabase.from("teacher_cpd_records").insert({
      org_id: orgId,
      user_id: userId,
      teacher_name: profile?.full_name || profile?.email || "",
      category: "self_eval",
      title: tx(`वार्षिक स्व-मूल्याङ्कन (${evalGrade})`, `Annual Self Evaluation (${evalGrade})`),
      organizer_or_journal: tx("वार्षिक स्व-मूल्याङ्कन मानक", "Annual Self Evaluation Rubric"),
      record_date: todayIso(),
      hours_or_credits: 0,
      score: totalEvalScore,
      notes:
        evalRemarks.trim() ||
        `Plan:${evalScores.planning}, Engage:${evalScores.engagement}, Research:${evalScores.research}, Inst:${evalScores.institutional}, Ethics:${evalScores.ethics}`,
    });
    setBusy(false);
    if (error) {
      toast.error(tx("मूल्याङ्कन सेभ गर्न सकिएन (v34 SQL रन गर्नुहोस्)।", "Could not save evaluation (run v34 SQL)."));
      return;
    }
    toast.success(tx("वार्षिक स्व-मूल्याङ्कन सुरक्षित गरियो।", "Annual self evaluation saved."));
    setEvalRemarks("");
    setEvalScores(DEFAULT_EVAL);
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
    title: tx("शिक्षक प्राज्ञिक विकास तथा वार्षिक स्व-मूल्याङ्कन प्रतिवेदन", "Teacher CPD & Annual Self Evaluation Report"),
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

  const pageMeta =
    activeTab === "self-eval"
      ? {
          icon: ClipboardList,
          title: tx("वार्षिक स्व-मूल्याङ्कन", "Annual Self Evaluation"),
          desc: tx("५ मापदण्डमा आधारित वार्षिक शिक्षक स्व-मूल्याङ्कन र प्रगति अभिलेख।", "Annual teacher self evaluation across 5 criteria with saved history."),
        }
      : activeTab === "eval-360"
        ? {
            icon: BarChart3,
            title: tx("३६०° मूल्याङ्कन (नतिजासहित)", "360° Evaluation"),
            desc: tx("स्वमूल्याङ्कन, विद्यार्थी/SQC, सहकर्मी, HOD, डायरी/CPD र विषयगत परीक्षा नतिजामा आधारित पारदर्शी मूल्याङ्कन।", "Transparent 6-dimension evaluation including contextualized subject exam outcomes."),
          }
        : {
            icon: Award,
            title: tx("तालिम, रिसर्च र प्रकाशन (CPD)", "CPD & Publications"),
            desc: tx("तालिम, कार्यशाला, अनुसन्धान, प्रकाशन र शोधपत्र सुपरिवेक्षण अभिलेख।", "Track trainings, workshops, research, publications & supervision records."),
          };

  const PageIcon = pageMeta.icon;

  // When Add CPD is open, show ONLY the form (no header, KPI strip, or table behind it)
  if (activeTab === "cpd" && cpdDraft) {
    return (
      <RecordModal
        open={Boolean(cpdDraft)}
        title={tx("नयाँ प्राज्ञिक विकास (CPD) रेकर्ड", "Add New CPD / Publication Record")}
        breadcrumb={tx("शिक्षक विकास / तालिम, रिसर्च र प्रकाशन", "Teacher Growth / CPD & Publications")}
        startInEdit
        dirty={cpdDirty}
        saving={busy}
        onClose={handleCancelCpd}
        onCancel={handleCancelCpd}
        onSave={handleSaveCpd}
        saveLabel={tx("सेभ गर्नुहोस्", "Save")}
        cancelLabel={tx("रद्द", "Cancel")}
        viewContent={<div />}
        editContent={
          <div className="space-y-4">
            <p className="rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-[11.5px] leading-relaxed text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/40 dark:text-indigo-200">
              {tx("CPD (Continuous Professional Development — निरन्तर पेशागत विकास): तालिम, कार्यशाला, अनुसन्धान परियोजना, जर्नल प्रकाशन, शोधपत्र सुपरिवेक्षण र सम्मानको अभिलेख यहाँ राख्नुहोस्।", "CPD (Continuous Professional Development): Record your trainings, workshops, research projects, journal publications, thesis supervision & awards here.")}
            </p>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("श्रेणी *", "Category *")}</label>
                <select className="field h-9 text-sm" value={cpdDraft.category} onChange={(e) => setCpdDraft((p) => (p ? { ...p, category: e.target.value as CpdCategory } : p))}>
                  {(["training", "workshop", "publication", "research", "supervision", "award"] as CpdCategory[]).map((k) => (
                    <option key={k} value={k}>{catLabels[k]}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शीर्षक *", "Title *")}</label>
                <input className="field h-9 text-sm" value={cpdDraft.title} onChange={(e) => setCpdDraft((p) => (p ? { ...p, title: e.target.value } : p))} placeholder={tx("जस्तै: Research Methodology Workshop", "e.g. Research Methodology Workshop")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("आयोजक / जर्नलको नाम", "Organizer / Journal")}</label>
                <input className="field h-9 text-sm" value={cpdDraft.organizer} onChange={(e) => setCpdDraft((p) => (p ? { ...p, organizer: e.target.value } : p))} placeholder={tx("जस्तै: UGC Nepal / MMC Journal", "e.g. UGC Nepal / MMC Journal")} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("मिति", "Date")}</label>
                <input type="date" className="field h-9 text-sm" value={cpdDraft.recordDate} onChange={(e) => setCpdDraft((p) => (p ? { ...p, recordDate: e.target.value } : p))} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("घण्टा / क्रेडिट", "Hours / Credits")}</label>
                <input type="number" min={0} step="0.5" className="field h-9 text-sm" value={cpdDraft.hours} onChange={(e) => setCpdDraft((p) => (p ? { ...p, hours: e.target.value } : p))} />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("प्रमाणपत्र / लेखको लिंक", "Certificate / Paper URL")}</label>
                <input type="url" className="field h-9 text-sm" value={cpdDraft.certUrl} onChange={(e) => setCpdDraft((p) => (p ? { ...p, certUrl: e.target.value } : p))} placeholder="https://..." />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("टिप्पणी / सारांश", "Notes / Summary")}</label>
                <textarea className="field min-h-[84px] text-sm" value={cpdDraft.notes} onChange={(e) => setCpdDraft((p) => (p ? { ...p, notes: e.target.value } : p))} />
              </div>
            </div>
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="page-toolbar">
        <div>
          <h1 className="page-title flex items-center gap-2 text-lg sm:text-xl">
            <PageIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {pageMeta.title}
          </h1>
          <p className="helper mt-0.5 text-xs sm:text-[13px]">{pageMeta.desc}</p>
          {activeTab === "cpd" && (
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {tx("CPD को पूरा रूप: Continuous Professional Development (निरन्तर पेशागत विकास) — तालिम, अनुसन्धान, प्रकाशन, सुपरिवेक्षण र सम्मानको प्रमाणित अभिलेख।", "CPD stands for Continuous Professional Development — a verified log of your trainings, research, publications, supervision & awards.")}
            </p>
          )}
        </div>
        {activeTab !== "eval-360" && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => downloadWord(buildReport(), "teacher-cpd-report")} className="btn-ghost btn-sm h-9 whitespace-nowrap">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Word
            </button>
            <button type="button" onClick={() => printOrPdf(buildReport())} className="btn-ghost btn-sm h-9 whitespace-nowrap">
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("प्रिन्ट / PDF", "Print / PDF")}
            </button>
            {activeTab === "cpd" && (
              <button type="button" onClick={() => setCpdDraft((prev) => prev ?? blankCpdDraft())} className="btn btn-sm h-9 whitespace-nowrap">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("नयाँ CPD थप्नुहोस्", "Add CPD")}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Students-Style KPI Summary Strip */}
      {activeTab !== "eval-360" && (
        <div className="flex flex-wrap items-stretch gap-2.5">
          <div className="flex min-w-[140px] flex-1 items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 dark:border-blue-900/50 dark:bg-blue-950/30">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-300">
              <Award className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold leading-none text-blue-700 num dark:text-blue-300">{fmtNum(cpdItems.length)}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-blue-600/80 dark:text-blue-300/80">{tx("कुल CPD", "TOTAL CPD")}</p>
            </div>
          </div>

          <div className="flex min-w-[140px] flex-1 items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-600 shadow-sm dark:bg-slate-900 dark:text-emerald-300">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold leading-none text-emerald-700 num dark:text-emerald-300">{fmtNum(totalHours)}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-emerald-600/80 dark:text-emerald-300/80">{tx("तालिम घण्टा", "HOURS")}</p>
            </div>
          </div>

          <div className="flex min-w-[140px] flex-1 items-center gap-3 rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 dark:border-violet-900/50 dark:bg-violet-950/30">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-violet-600 shadow-sm dark:bg-slate-900 dark:text-violet-300">
              <GraduationCap className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold leading-none text-violet-700 num dark:text-violet-300">{fmtNum(pubCount)}</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-violet-600/80 dark:text-violet-300/80">{tx("रिसर्च / प्रकाशन", "RESEARCH & PUBS")}</p>
            </div>
          </div>

          <div className="flex min-w-[140px] flex-1 items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/30">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-amber-600 shadow-sm dark:bg-slate-900 dark:text-amber-300">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-lg font-extrabold leading-none text-amber-700 num dark:text-amber-300">
                {evalItems[0]?.score != null ? `${fmtNum(evalItems[0].score)}%` : `${fmtNum(totalEvalScore)}%`}
              </p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-amber-600/80 dark:text-amber-300/80">{tx("स्व-मूल्याङ्कन", "SELF SCORE")}</p>
            </div>
          </div>
        </div>
      )}

      {sqlMissing && activeTab !== "eval-360" && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
          {tx("प्राज्ञिक विकास पोर्टफोलियो सक्रिय गर्न Supabase SQL Editor मा v34 migration (20261222000016_v34_resources_and_cpd_portfolio.sql) रन गर्नुहोस्।", "Run the v34 SQL migration (20261222000016_v34_resources_and_cpd_portfolio.sql) in Supabase SQL Editor to activate the CPD Portfolio.")}
        </div>
      )}

      {/* TAB 1: CPD & Publications */}
      {activeTab === "cpd" && (
        <div className="space-y-4">
          {loading ? (
            <div className="card space-y-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 rounded-lg" />)}</div>
          ) : (
            <>
              {/* Desktop Royal-Blue Sticky Header Table (always visible even when empty) */}
              <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:block dark:border-slate-700 dark:bg-slate-900">
                <div className="max-h-[65vh] overflow-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-blue-700 text-[11px] font-bold uppercase tracking-wider text-white dark:bg-blue-900">
                      <tr>
                        <th className="px-3.5 py-2.5">#</th>
                        <th className="px-3.5 py-2.5">{tx("मिति", "Date")}</th>
                        <th className="px-3.5 py-2.5">{tx("श्रेणी", "Category")}</th>
                        <th className="px-3.5 py-2.5">{tx("शीर्षक", "Title")}</th>
                        <th className="px-3.5 py-2.5">{tx("आयोजक / जर्नल", "Organizer / Journal")}</th>
                        <th className="px-3.5 py-2.5 text-right">{tx("घण्टा", "Hours")}</th>
                        <th className="px-3.5 py-2.5 text-right">{tx("कार्य", "Actions")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {cpdItems.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                            {tx("अहिलेसम्म कुनै तालिम वा प्रकाशन रेकर्ड थपिएको छैन। माथिको Add CPD बटनबाट थप्नुहोस्।", "No CPD or publication records added yet. Click Add CPD above to get started.")}
                          </td>
                        </tr>
                      ) : cpdItems.map((r, idx) => (
                        <tr key={r.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50">
                          <td className="px-3.5 py-2.5 text-slate-500 num">{fmtNum(idx + 1)}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-slate-600 num dark:text-slate-300">{displayDate(r.record_date, datePref)}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5">
                            <span className="badge badge-neutral">{catLabels[r.category]}</span>
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{r.title}</td>
                          <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">{r.organizer_or_journal || "—"}</td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right font-semibold text-emerald-700 num dark:text-emerald-300">
                            {r.hours_or_credits > 0 ? `${fmtNum(r.hours_or_credits)} ${tx("घण्टा", "hrs")}` : "—"}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {r.certificate_url && (
                                <a href={r.certificate_url} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm h-7 px-2 text-xs">
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              )}
                              {(r.user_id === userId || can.campusAdmin || can.superAdmin) && (
                                <button type="button" onClick={() => void handleDelete(r.id)} className="btn-danger btn-sm h-7 px-2" aria-label={tx("मेटाउनुहोस्", "Delete")}>
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-2.5 md:hidden">
                {cpdItems.length === 0 ? (
                  <div className="card py-8 text-center text-sm text-slate-500">
                    {tx("अहिलेसम्म कुनै तालिम वा प्रकाशन रेकर्ड थपिएको छैन।", "No CPD or publication records added yet.")}
                  </div>
                ) : cpdItems.map((r) => (
                  <div key={r.id} className="card p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="badge badge-neutral">{catLabels[r.category]}</span>
                          <span className="text-[11px] text-slate-500 num">{displayDate(r.record_date, datePref)}</span>
                          {r.hours_or_credits > 0 && (
                            <span className="badge badge-success num">{fmtNum(r.hours_or_credits)} {tx("घण्टा", "hrs")}</span>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">{r.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {[r.organizer_or_journal, r.teacher_name].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {r.certificate_url && (
                          <a href={r.certificate_url} target="_blank" rel="noopener noreferrer" className="btn-ghost btn-sm h-8 px-2">
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          </a>
                        )}
                        {(r.user_id === userId || can.campusAdmin || can.superAdmin) && (
                          <button type="button" onClick={() => void handleDelete(r.id)} className="btn-danger btn-sm h-8 px-2" aria-label={tx("मेटाउनुहोस्", "Delete")}>
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Annual Self Evaluation (renamed from Annual QAA Evaluation) */}
      {activeTab === "self-eval" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="overflow-hidden rounded-xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white shadow-sm lg:col-span-7 dark:border-slate-700 dark:border-t-indigo-500 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 dark:border-slate-700">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base dark:text-slate-100">
                <BookOpenCheck className="h-4.5 w-4.5 text-indigo-600" aria-hidden="true" />
                {tx("वार्षिक स्व-मूल्याङ्कन फाराम", "Annual Self Evaluation Form")}
              </h2>
              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 num dark:bg-indigo-950 dark:text-indigo-200">
                {fmtNum(totalEvalScore)} / {fmtNum(100)} ({evalGrade})
              </span>
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div className="space-y-3.5">
                {criteriaList.map((c) => (
                  <div key={c.key} className="rounded-lg border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>{c.label}</span>
                      <span className="rounded bg-white px-2 py-0.5 font-bold text-indigo-700 shadow-sm num dark:bg-slate-900 dark:text-indigo-300">
                        {fmtNum(evalScores[c.key])} / {fmtNum(20)}
                      </span>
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
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tx("मुख्य उपलब्धि र आगामी सुधार योजना", "Key achievements & improvement goals")}
                </label>
                <textarea
                  className="field min-h-[90px] text-sm"
                  value={evalRemarks}
                  onChange={(e) => setEvalRemarks(e.target.value)}
                  placeholder={tx("यस शैक्षिक वर्षका मुख्य उपलब्धिहरू लेख्नुहोस्...", "Summarize key achievements for this academic year...")}
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 sm:px-5 dark:border-slate-700 dark:bg-slate-900">
              {evalDirty && (
                <button type="button" onClick={() => setConfirmEvalReset(true)} disabled={busy} className="btn-ghost btn-sm h-9 whitespace-nowrap">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("रद्द", "Cancel")}
                </button>
              )}
              <button type="button" onClick={() => void handleSaveEvaluation()} disabled={busy} className="btn btn-sm h-9 whitespace-nowrap">
                <Check className="h-4 w-4" aria-hidden="true" />
                {tx("स्व-मूल्याङ्कन सेभ गर्नुहोस्", "Save Self Evaluation")}
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-5 dark:border-slate-700 dark:bg-slate-900">
            <div className="border-b border-slate-200 bg-blue-700 px-4 py-3 text-white dark:bg-blue-900">
              <h3 className="text-xs font-bold uppercase tracking-wider">{tx("सुरक्षित स्व-मूल्याङ्कन अभिलेख", "Saved Self Evaluation History")}</h3>
            </div>
            <div className="p-4">
              {evalItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">{tx("अहिलेसम्म कुनै स्व-मूल्याङ्कन सेभ गरिएको छैन।", "No self evaluations saved yet.")}</p>
              ) : (
                <div className="space-y-2.5">
                  {evalItems.map((ev) => (
                    <div key={ev.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{ev.title}</p>
                        <p className="text-xs text-slate-500 num">{displayDate(ev.record_date, datePref)} · {ev.teacher_name}</p>
                        {ev.notes && <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{ev.notes}</p>}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="badge badge-success num">{fmtNum(ev.score ?? 0)}%</span>
                        {(ev.user_id === userId || can.campusAdmin || can.superAdmin) && (
                          <button type="button" onClick={() => void handleDelete(ev.id)} className="btn-danger btn-sm h-7 px-2" aria-label={tx("मेटाउनुहोस्", "Delete")}>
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
        </div>
      )}

      {/* TAB 3: 360° Evaluation */}
      {activeTab === "eval-360" && <Teacher360Panel />}

      {/* Amber Confirmation Dialog for Self Evaluation Cancel */}
      {confirmEvalReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px]" role="dialog" aria-modal="true">
          <div className="w-full max-w-md overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-slate-900">
            <div className="bg-amber-500 px-5 py-3 text-white">
              <h3 className="text-base font-bold">{tx("फाराम रद्द गर्ने", "Close Form")}</h3>
            </div>
            <div className="flex items-start gap-3.5 px-5 py-5">
              <AlertTriangle className="mt-0.5 h-8 w-8 shrink-0 text-amber-500" aria-hidden="true" />
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {tx("के तपाईं सेभ नगरिएका परिवर्तनहरू रद्द गर्न निश्चित हुनुहुन्छ?", "Are you sure you want to close? Any unsaved changes will be lost.")}
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 px-5 pb-5">
              <button type="button" onClick={() => setConfirmEvalReset(false)} className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                {tx("होइन", "No")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEvalScores(DEFAULT_EVAL);
                  setEvalRemarks("");
                  setConfirmEvalReset(false);
                  toast.info(tx("स्व-मूल्याङ्कन परिवर्तन रद्द गरियो।", "Self evaluation changes discarded."));
                }}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                {tx("हो, पुष्टि गर्नुहोस्", "Yes, Confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
