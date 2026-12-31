import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BookOpen,
  Globe,
  Lock,
  Plus,
  Search,
  ExternalLink,
  FileText,
  Presentation,
  Video,
  Headphones,
  HelpCircle,
  Layers,
  Trash2,
  X,
  Check,
  Building2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { useT } from "../lib/i18n";
import { asRows } from "../lib/crud";
import { enqueueOfflineItem } from "../lib/offlineSync";
import { useReportOrg } from "../components/reports/ReportLetterhead";

type ResourceType = "pdf" | "audio" | "slides" | "video" | "question_bank" | "lesson_plan" | "other";

interface ResourceRow {
  id: string;
  org_id: string;
  author_user_id: string;
  author_name: string;
  campus_name: string;
  title: string;
  resource_type: ResourceType;
  subject_name: string;
  unit_label: string;
  description: string;
  resource_url: string;
  is_shared: boolean;
  created_at: string;
}

const OTHER_SUBJECT_VALUE = "__other__";

const normalizeUrl = (raw: string) => {
  const s = raw.trim();
  if (!s) return "";
  if (/^data:/i.test(s)) return s;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};

export default function ResourcesHub() {
  const { tx, pick } = useT();
  const { can, profile } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const org = useReportOrg();

  const canAdd = can.teacher || can.deptHead || can.campusAdmin || can.superAdmin;

  const [tab, setTab] = useState<"campus" | "shared" | "qbank">("campus");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<ResourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [sqlMissing, setSqlMissing] = useState(false);

  // शिक्षकका विषयहरू (आफ्नो विषय छान्न + नभएको खण्डमा Other)
  const [mySubjects, setMySubjects] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [title, setTitle] = useState("");
  const [resourceType, setResourceType] = useState<ResourceType>("pdf");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [customSubjectName, setCustomSubjectName] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [resourceUrl, setResourceUrl] = useState("");
  const [pdfFileName, setPdfFileName] = useState("");
  const [description, setDescription] = useState("");
  const [isShared, setIsShared] = useState(false);

  const load = useCallback(async () => {
    if (!orgId) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from("teaching_resources")
      .select("id,org_id,author_user_id,author_name,campus_name,title,resource_type,subject_name,unit_label,description,resource_url,is_shared,created_at")
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      setSqlMissing(true);
      setItems([]);
    } else {
      setSqlMissing(false);
      setItems(asRows<ResourceRow>(data));
    }
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  // शिक्षकलाई असाइन भएका विषयहरू लोड गर्ने (एडमिन/हेडका लागि क्याम्पसका विषयहरू)
  useEffect(() => {
    if (!orgId || !canAdd) {
      setMySubjects([]);
      return;
    }
    let alive = true;
    (async () => {
      const q = supabase
        .from("class_subjects")
        .select("teacher_user_id,subjects(name,name_en),classes(name,name_en)")
        .eq("org_id", orgId);
      const res = can.campusAdmin || can.deptHead || can.superAdmin
        ? await q
        : await q.eq("teacher_user_id", userId ?? "");
      if (!alive || res.error) return;
      const names = new Set<string>();
      for (const row of asRows<{
        subjects: { name: string; name_en: string | null } | null;
        classes: { name: string; name_en: string | null } | null;
      }>(res.data)) {
        const sub = row.subjects ? pick(row.subjects.name, row.subjects.name_en) : "";
        const cls = row.classes ? pick(row.classes.name, row.classes.name_en) : "";
        const label = [cls, sub].filter(Boolean).join(" · ");
        if (label) names.add(label);
      }
      setMySubjects(Array.from(names).sort((a, b) => a.localeCompare(b)));
    })();
    return () => { alive = false; };
  }, [orgId, userId, canAdd, can.campusAdmin, can.deptHead, can.superAdmin, pick]);

  const typeMeta: Record<ResourceType, { label: string; icon: typeof FileText; tone: string }> = {
    pdf: { label: tx("PDF / नोट्स", "PDF / Notes"), icon: FileText, tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300" },
    audio: { label: tx("अडियो (Audio)", "Audio"), icon: Headphones, tone: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300" },
    slides: { label: tx("स्लाइड (PPT)", "Slides (PPT)"), icon: Presentation, tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300" },
    video: { label: tx("भिडियो पाठ", "Video Lesson"), icon: Video, tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300" },
    question_bank: { label: tx("प्रश्नबैंक", "Question Bank"), icon: HelpCircle, tone: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300" },
    lesson_plan: { label: tx("पाठ योजना", "Lesson Plan"), icon: Layers, tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" },
    other: { label: tx("अन्य सामग्री", "Other"), icon: BookOpen, tone: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
  };

  // फिल्टर बारमा उपलब्ध सबै विषयहरूको सूची (शिक्षक र विद्यार्थी दुवैका लागि)
  const availableSubjects = useMemo(() => {
    const s = new Set<string>();
    items.forEach((it) => {
      if (tab === "campus" && it.org_id !== orgId) return;
      if (tab === "shared" && !it.is_shared) return;
      if (tab === "qbank" && it.resource_type !== "question_bank") return;
      const name = it.subject_name.trim();
      if (name) s.add(name);
    });
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [items, tab, orgId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (tab === "campus" && it.org_id !== orgId) return false;
      if (tab === "shared" && !it.is_shared) return false;
      if (tab === "qbank" && it.resource_type !== "question_bank") return false;
      if (typeFilter !== "all" && it.resource_type !== typeFilter) return false;
      if (subjectFilter !== "all" && it.subject_name.trim().toLowerCase() !== subjectFilter.toLowerCase()) return false;
      if (!q) return true;
      return `${it.title} ${it.subject_name} ${it.unit_label} ${it.author_name} ${it.campus_name} ${it.description}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, tab, orgId, typeFilter, subjectFilter, search]);

  const resetForm = () => {
    setTitle("");
    setResourceType(tab === "qbank" ? "question_bank" : "pdf");
    setSelectedSubject(mySubjects[0] ?? OTHER_SUBJECT_VALUE);
    setCustomSubjectName("");
    setUnitLabel("");
    setResourceUrl("");
    setPdfFileName("");
    setDescription("");
    setIsShared(tab === "shared");
  };

  const handlePdfUpload = async (file: File) => {
    if (!orgId) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error(tx("कृपया PDF फाइल मात्र छान्नुहोस्।", "Please choose a PDF file only."));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(tx("PDF फाइल 5 MB भन्दा सानो हुनुपर्छ। ठूलो फाइलको Drive लिंक राख्नुहोस्।", "PDF must be under 5 MB. Use a Drive link for larger files."));
      return;
    }
    setUploadingPdf(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${orgId}/${Date.now()}_${safeName}`;
      const up = await supabase.storage.from("resources").upload(path, file, {
        contentType: "application/pdf",
        upsert: false,
      });
      if (!up.error) {
        const pub = supabase.storage.from("resources").getPublicUrl(path);
        setResourceUrl(pub.data.publicUrl);
        setPdfFileName(file.name);
        toast.success(tx("PDF फाइल अपलोड भयो।", "PDF file uploaded."));
      } else {
        // यदि Storage bucket सेट नभएको भए 1.5 MB सम्मको PDF सुरक्षित data URL मा राख्ने
        if (file.size <= 1.5 * 1024 * 1024) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("read error"));
            reader.readAsDataURL(file);
          });
          setResourceUrl(dataUrl);
          setPdfFileName(file.name);
          toast.success(tx("PDF फाइल जोडियो (सेभ गर्नुहोस्)।", "PDF attached — click Save."));
        } else {
          toast.error(tx("PDF अपलोड गर्न Supabase 'resources' bucket आवश्यक छ वा Drive लिंक राख्नुहोस्।", "Supabase 'resources' bucket is needed for large PDFs, or paste a Drive link."));
        }
      }
    } catch {
      toast.error(tx("PDF फाइल पढ्न सकिएन।", "Could not read PDF file."));
    } finally {
      setUploadingPdf(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId || !userId) return;
    if (!title.trim()) {
      toast.error(tx("सामग्रीको शीर्षक लेख्नुहोस्।", "Please enter a resource title."));
      return;
    }

    const finalSubject =
      selectedSubject === OTHER_SUBJECT_VALUE
        ? customSubjectName.trim() || tx("अन्य (Other)", "Other")
        : selectedSubject.trim();

    const payload = {
      org_id: orgId,
      author_user_id: userId,
      author_name: profile?.full_name || profile?.email || "",
      campus_name: org ? pick(org.name, org.name_en) : "",
      title: title.trim(),
      resource_type: resourceType,
      subject_name: finalSubject,
      unit_label: unitLabel.trim(),
      description: description.trim(),
      resource_url: normalizeUrl(resourceUrl),
      is_shared: isShared,
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueOfflineItem({
        table: "teaching_resources",
        action: "insert",
        payload,
        label: payload.title,
      });
      toast.success(tx("अफलाइन सेभ भयो — नेट आएपछि स्वतः सिंक हुनेछ।", "Saved offline — will auto-sync on reconnect."));
      resetForm();
      setFormOpen(false);
      return;
    }

    setBusy(true);
    const { error } = await supabase.from("teaching_resources").insert(payload);
    setBusy(false);

    if (error) {
      toast.error(tx("सेभ गर्न सकिएन (v34/v55 SQL रन भएको छ कि जाँच गर्नुहोस्)।", "Could not save (check if v34/v55 SQL migration is applied)."));
      return;
    }
    toast.success(tx("पाठ्यसामग्री सुरक्षित गरियो।", "Teaching resource saved."));
    resetForm();
    setFormOpen(false);
    void load();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("teaching_resources").delete().eq("id", id);
    if (error) {
      toast.error(tx("मेटाउन सकिएन।", "Could not delete."));
      return;
    }
    setItems((prev) => prev.filter((x) => x.id !== id));
    toast.success(tx("सामग्री हटाइयो।", "Resource deleted."));
  };

  const toggleShare = async (row: ResourceRow) => {
    const next = !row.is_shared;
    const { error } = await supabase.from("teaching_resources").update({ is_shared: next }).eq("id", row.id);
    if (error) {
      toast.error(tx("स्थिति बदल्न सकिएन।", "Could not update sharing status."));
      return;
    }
    setItems((prev) => prev.map((x) => (x.id === row.id ? { ...x, is_shared: next } : x)));
    toast.success(next ? tx("अन्तर-क्याम्पस शेयर गरियो।", "Shared across campuses.") : tx("आफ्नै क्याम्पसमा मात्र सीमित गरियो।", "Set to campus-only."));
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="page-toolbar">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <BookOpen className="h-6 w-6 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {tx("पाठ्यसामग्री र शेयरिङ हब", "Resources & Sharing Hub")}
          </h1>
          <p className="helper mt-1">
            {tx("विषयगत PDF, अडियो, भिडियो, स्लाइड (PPT), प्रश्नबैंक र अन्तर-क्याम्पस शैक्षिक आदान-प्रदान।", "Subject-wise PDFs, audio, video, slides (PPT), question bank & inter-campus sharing.")}
          </p>
        </div>
        {canAdd && (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setFormOpen((v) => !v);
            }}
            className="btn whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tx("नयाँ सामग्री थप्नुहोस्", "Add resource")}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="tab-bar border-b border-slate-200 pb-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => { setTab("campus"); setSubjectFilter("all"); }}
          className={tab === "campus" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("आफ्नै क्याम्पस", "My Campus")}
        </button>
        <button
          type="button"
          onClick={() => { setTab("shared"); setSubjectFilter("all"); }}
          className={tab === "shared" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}
        >
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("अन्तर-क्याम्पस शेयरिङ", "Inter-Campus Shared")}
        </button>
        <button
          type="button"
          onClick={() => { setTab("qbank"); setSubjectFilter("all"); }}
          className={tab === "qbank" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("प्रश्नबैंक (Q-Bank)", "Question Bank")}
        </button>
      </div>

      {sqlMissing && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
          {tx("पाठ्यसामग्री हब सक्रिय गर्न Supabase SQL Editor मा v34 र v55 migration रन गर्नुहोस्।", "Run the v34 and v55 SQL migrations in Supabase SQL Editor to activate the Resources Hub.")}
        </div>
      )}

      {/* Add Resource Form */}
      {formOpen && canAdd && (
        <form onSubmit={handleSave} className="card space-y-4 border-indigo-200/80 dark:border-indigo-900">
          <div className="flex items-center justify-between">
            <h2 className="section-title">{tx("नयाँ पाठ्यसामग्री / प्रश्नबैंक", "New Teaching Resource / Question Bank")}</h2>
            <button type="button" onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-slate-600" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="form-grid">
            <div>
              <label className="field-label">{tx("शीर्षक *", "Title *")}</label>
              <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tx("जस्तै: Unit 2 Macroeconomics Notes", "e.g. Unit 2 Macroeconomics Notes")} required />
            </div>
            <div>
              <label className="field-label">{tx("प्रकार", "Type")}</label>
              <select className="field" value={resourceType} onChange={(e) => setResourceType(e.target.value as ResourceType)}>
                {(Object.keys(typeMeta) as ResourceType[]).map((k) => (
                  <option key={k} value={k}>{typeMeta[k].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">{tx("विषय छनोट (वा Other)", "Select Subject (or Other)")}</label>
              <select
                className="field"
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
              >
                {mySubjects.map((sub) => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
                <option value={OTHER_SUBJECT_VALUE}>{tx("अन्य (Other)", "Other")}</option>
              </select>
            </div>
            {selectedSubject === OTHER_SUBJECT_VALUE ? (
              <div>
                <label className="field-label">{tx("अन्य विषयको नाम", "Custom Subject Name")}</label>
                <input
                  className="field"
                  value={customSubjectName}
                  onChange={(e) => setCustomSubjectName(e.target.value)}
                  placeholder={tx("जस्तै: Research Methodology / General", "e.g. Research Methodology / General")}
                />
              </div>
            ) : (
              <div>
                <label className="field-label">{tx("एकाइ / अध्याय", "Unit / Chapter")}</label>
                <input className="field" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} placeholder={tx("जस्तै: Unit 3", "e.g. Unit 3")} />
              </div>
            )}
            {selectedSubject === OTHER_SUBJECT_VALUE && (
              <div>
                <label className="field-label">{tx("एकाइ / अध्याय", "Unit / Chapter")}</label>
                <input className="field" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} placeholder={tx("जस्तै: Unit 3", "e.g. Unit 3")} />
              </div>
            )}

            <div className="space-y-2 sm:col-span-2">
              <label className="field-label">
                {resourceType === "pdf"
                  ? tx("PDF फाइल अपलोड वा लिंक राख्नुहोस्", "Upload PDF file or paste link")
                  : tx("अडियो / भिडियो / PPT / Drive लिंक", "Audio / Video / PPT / Drive Link")}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type={/^data:/i.test(resourceUrl) ? "text" : "url"}
                  className="field flex-1"
                  value={/^data:/i.test(resourceUrl) ? pdfFileName || "PDF attached" : resourceUrl}
                  onChange={(e) => { setPdfFileName(""); setResourceUrl(e.target.value); }}
                  placeholder={resourceType === "pdf" ? "https://drive.google.com/..." : "https://youtube.com/... / https://docs.google.com/..."}
                />
                {resourceType === "pdf" && (
                  <label className="btn-ghost cursor-pointer whitespace-nowrap">
                    <Upload className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    {uploadingPdf ? tx("अपलोड हुँदै…", "Uploading…") : tx("PDF छान्नुहोस्", "Upload PDF")}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      disabled={uploadingPdf}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handlePdfUpload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>
              {pdfFileName && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  {tx(`जोडिएको फाइल: ${pdfFileName}`, `Attached PDF: ${pdfFileName}`)}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="field-label">{tx("संक्षिप्त विवरण", "Short description")}</label>
            <textarea className="field min-h-[72px]" value={description} onChange={(e) => setDescription(e.target.value)} placeholder={tx("विद्यार्थी वा शिक्षकका लागि उपयोगी नोट...", "Helpful context for students or teachers...")} />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3.5 py-2.5 text-sm dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <input type="checkbox" checked={isShared} onChange={(e) => setIsShared(e.target.checked)} className="h-4 w-4 rounded accent-indigo-600" />
            <div>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {tx("अन्तर-क्याम्पस शेयर गर्नुहोस् (Inter-Campus Commons)", "Share across campuses (Inter-Campus Commons)")}
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tx("यो चेक गरेमा अन्य क्याम्पसका शिक्षकहरूले पनि यो सामग्री हेर्न र उपयोग गर्न सक्नेछन्।", "If checked, teachers from other campuses can discover and use this material.")}
              </p>
            </div>
          </label>

          <div className="form-actions">
            <button type="button" onClick={() => setFormOpen(false)} className="btn-ghost" disabled={busy}>
              {tx("रद्द", "Cancel")}
            </button>
            <button type="submit" className="btn" disabled={busy || uploadingPdf}>
              <Check className="h-4 w-4" aria-hidden="true" />
              {tx("सेभ गर्नुहोस्", "Save")}
            </button>
          </div>
        </form>
      )}

      {/* Search, Subject & Type Filters */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="field pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tx("शीर्षक, विषय वा शिक्षक खोज्नुहोस्…", "Search title, subject, or teacher…")}
            />
          </label>

          <select
            className="field sm:w-64"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label={tx("विषय अनुसार छान्नुहोस्", "Filter by subject")}
          >
            <option value="all">{tx("सबै विषय (All Subjects)", "All Subjects")}</option>
            {availableSubjects.map((sub) => (
              <option key={sub} value={sub}>{sub}</option>
            ))}
          </select>
        </div>

        <div className="tab-bar">
          <button type="button" onClick={() => setTypeFilter("all")} className={typeFilter === "all" ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}>
            {tx("सबै", "All")}
          </button>
          {(Object.keys(typeMeta) as ResourceType[]).map((k) => (
            <button key={k} type="button" onClick={() => setTypeFilter(k)} className={typeFilter === k ? "btn btn-sm whitespace-nowrap" : "btn-ghost btn-sm whitespace-nowrap"}>
              {typeMeta[k].label}
            </button>
          ))}
        </div>
      </div>

      {/* Resource Cards */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="skeleton h-36 rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {tx("यस खण्डमा अहिलेसम्म कुनै पाठ्यसामग्री छैन।", "No teaching resources found in this view yet.")}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const meta = typeMeta[item.resource_type] ?? typeMeta.other;
            const Icon = meta.icon;
            const isOwner = item.author_user_id === userId || can.campusAdmin || can.superAdmin;
            return (
              <article key={item.id} className="card flex flex-col justify-between gap-3 transition hover:border-indigo-300 dark:hover:border-indigo-700">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${meta.tone}`}>
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.is_shared ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                      {item.is_shared ? <Globe className="h-3 w-3" aria-hidden="true" /> : <Lock className="h-3 w-3" aria-hidden="true" />}
                      {item.is_shared ? tx("साझा", "Shared") : tx("निजी", "Campus")}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-sm font-bold text-slate-900 dark:text-slate-100">{item.title}</h3>
                  {(item.subject_name || item.unit_label) && (
                    <p className="mt-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                      {[item.subject_name, item.unit_label].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {item.description && (
                    <p className="mt-1.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">{item.description}</p>
                  )}
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate font-medium">{item.author_name || "—"}</span>
                    {item.campus_name && (
                      <span className="inline-flex shrink-0 items-center gap-1 truncate">
                        <Building2 className="h-3 w-3" aria-hidden="true" />
                        {item.campus_name}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.resource_url && (
                      <a
                        href={item.resource_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={/^data:application\/pdf/i.test(item.resource_url) ? `${item.title}.pdf` : undefined}
                        className="btn btn-sm flex-1 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx("खोल्नुहोस्", "Open")}
                      </a>
                    )}
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={() => void toggleShare(item)}
                          className="btn-ghost btn-sm whitespace-nowrap"
                          title={tx("शेयरिङ बदल्नुहोस्", "Toggle sharing")}
                        >
                          {item.is_shared ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : <Globe className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.id)}
                          className="btn-danger btn-sm"
                          aria-label={tx("मेटाउनुहोस्", "Delete")}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
