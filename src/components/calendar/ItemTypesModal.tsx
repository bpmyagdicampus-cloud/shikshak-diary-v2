import { useState } from "react";
import { X, Plus, Trash2, Check, Pencil } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "../../lib/supabase";
import { useT } from "../../lib/i18n";

export interface DeptItemType {
  id?: string;
  code: string;
  ne: string;
  en: string;
  sortOrder?: number;
}

export const DEFAULT_DEPT_ITEM_TYPES: DeptItemType[] = [
  { code: "class_start", ne: "कक्षा आरम्भ", en: "Classes Start", sortOrder: 10 },
  { code: "orientation", ne: "कक्षा अभिमुखीकरण", en: "Course Orientation", sortOrder: 20 },
  { code: "welcome", ne: "स्वागत कार्यक्रम", en: "Welcome Program", sortOrder: 30 },
  { code: "internal_exam", ne: "आन्तरिक परीक्षा", en: "Internal Examination", sortOrder: 40 },
  { code: "result_analysis", ne: "नतिजा विश्लेषण", en: "Result Analysis", sortOrder: 50 },
  { code: "result_prize", ne: "नतिजा प्रकाशन तथा पुरस्कार वितरण", en: "Result Publication & Prize Distribution", sortOrder: 60 },
  { code: "remedial", ne: "उपचारात्मक कक्षा", en: "Remedial Classes", sortOrder: 70 },
  { code: "guest_lecture", ne: "अतिथि व्याख्यान", en: "Guest Lecture", sortOrder: 80 },
  { code: "scholarship", ne: "छात्रवृत्ति वितरण", en: "Scholarship Distribution", sortOrder: 90 },
  { code: "fieldwork_practical", ne: "फिल्ड वर्क / परियोजना कार्य / प्रयोगात्मक अभिमुखीकरण", en: "Field Work / Project Work / Practical Orientation as Needed", sortOrder: 100 },
  { code: "viva", ne: "भाइभा", en: "Viva Voce", sortOrder: 110 },
  { code: "board_exam", ne: "त्रि.वि. वार्षिक परीक्षा", en: "TU Board Examination", sortOrder: 120 },
  { code: "other", ne: "अन्य", en: "Other", sortOrder: 999 },
];

interface Props {
  orgId: string;
  types: DeptItemType[];
  onClose: () => void;
  onChange: (next: DeptItemType[]) => void;
}

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `type_${Date.now()}`;

export default function ItemTypesModal({ orgId, types, onClose, onChange }: Props) {
  const { tx } = useT();
  const [newNe, setNewNe] = useState("");
  const [newEn, setNewEn] = useState("");
  const [editCode, setEditCode] = useState<string | null>(null);
  const [editNe, setEditNe] = useState("");
  const [editEn, setEditEn] = useState("");
  const [busy, setBusy] = useState(false);

  const persistAll = async (nextList: DeptItemType[]) => {
    try {
      localStorage.setItem(`acad_cal_item_types_${orgId}`, JSON.stringify(nextList));
    } catch {
      // ignore quota
    }
    onChange(nextList);
  };

  const handleAdd = async () => {
    if (!newNe.trim() && !newEn.trim()) {
      toast.error(tx("नेपाली वा अंग्रेजी नाम लेख्नुहोस्।", "Enter Nepali or English label."));
      return;
    }
    const labelNe = newNe.trim() || newEn.trim();
    const labelEn = newEn.trim() || newNe.trim();
    let code = slugify(labelEn);
    if (types.some((t) => t.code === code)) code = `${code}_${Date.now().toString().slice(-4)}`;

    const entry: DeptItemType = { code, ne: labelNe, en: labelEn, sortOrder: (types.length + 1) * 10 };
    setBusy(true);
    const res = await supabase.from("academic_calendar_item_types").insert({
      org_id: orgId,
      code: entry.code,
      label_ne: entry.ne,
      label_en: entry.en,
      sort_order: entry.sortOrder,
      is_active: true,
    });
    setBusy(false);

    if (res.error && !/does not exist|relation/i.test(res.error.message)) {
      toast.error(res.error.message);
      return;
    }
    await persistAll([...types, entry]);
    setNewNe("");
    setNewEn("");
    toast.success(tx("प्रकार थपियो", "Item type added"));
  };

  const startEdit = (t: DeptItemType) => {
    setEditCode(t.code);
    setEditNe(t.ne);
    setEditEn(t.en);
  };

  const handleSaveEdit = async (code: string) => {
    const labelNe = editNe.trim() || editEn.trim();
    const labelEn = editEn.trim() || editNe.trim();
    if (!labelNe) return;

    setBusy(true);
    const res = await supabase
      .from("academic_calendar_item_types")
      .upsert(
        { org_id: orgId, code, label_ne: labelNe, label_en: labelEn, is_active: true },
        { onConflict: "org_id,code" }
      );
    setBusy(false);
    if (res.error && !/does not exist|relation/i.test(res.error.message)) {
      toast.error(res.error.message);
      return;
    }
    await persistAll(types.map((t) => (t.code === code ? { ...t, ne: labelNe, en: labelEn } : t)));
    setEditCode(null);
    toast.success(tx("अपडेट भयो", "Updated"));
  };

  const handleDelete = async (code: string) => {
    if (!confirm(tx("यो प्रकार हटाउने?", "Remove this item type?"))) return;
    setBusy(true);
    const res = await supabase
      .from("academic_calendar_item_types")
      .delete()
      .eq("org_id", orgId)
      .eq("code", code);
    setBusy(false);
    if (res.error && !/does not exist|relation/i.test(res.error.message)) {
      toast.error(res.error.message);
      return;
    }
    await persistAll(types.filter((t) => t.code !== code));
    toast.success(tx("हटाइयो", "Removed"));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {tx("कार्यक्रमका प्रकार व्यवस्थापन", "Manage Item Types")}
            </h2>
            <p className="text-xs text-slate-500">
              {tx("जाडो/गर्मी/दशैं बिदाहरू क्याम्पस वार्षिक पात्रोमा राख्नुहोस्; यहाँ विभागीय कार्यक्रमका प्रकार मात्र राख्नुहोस्।", "Keep holidays in Campus Annual Calendar; manage department program types here.")}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={tx("बन्द", "Close")}>
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Add new type */}
        <div className="grid gap-2 border-b border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-[1fr_1fr_auto] dark:border-slate-800 dark:bg-slate-800/40">
          <input className="field h-9 text-sm" placeholder={tx("नेपाली नाम (जस्तै: खेलकुद सप्ताह)", "Nepali label")} value={newNe} onChange={(e) => setNewNe(e.target.value)} />
          <input className="field h-9 text-sm" placeholder={tx("अंग्रेजी नाम (जस्तै: Sports Week)", "English label")} value={newEn} onChange={(e) => setNewEn(e.target.value)} />
          <button type="button" disabled={busy} onClick={() => void handleAdd()} className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-brand px-3.5 text-sm font-semibold text-white hover:opacity-90">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tx("थप्नुहोस्", "Add")}
          </button>
        </div>

        {/* Existing types list */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="space-y-2">
            {types.map((t) => (
              <div key={t.code} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700">
                {editCode === t.code ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <input className="field h-8 flex-1 min-w-[140px] text-xs" value={editNe} onChange={(e) => setEditNe(e.target.value)} placeholder="नेपाली" />
                    <input className="field h-8 flex-1 min-w-[140px] text-xs" value={editEn} onChange={(e) => setEditEn(e.target.value)} placeholder="English" />
                    <button type="button" disabled={busy} onClick={() => void handleSaveEdit(t.code)} className="inline-flex h-8 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-xs font-semibold text-white">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {tx("सेभ", "Save")}
                    </button>
                    <button type="button" onClick={() => setEditCode(null)} className="inline-flex h-8 items-center rounded-md border border-slate-300 px-2 text-xs text-slate-600 dark:border-slate-600 dark:text-slate-300">
                      {tx("रद्द", "Cancel")}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.ne}</div>
                      <div className="text-xs text-slate-500">{t.en}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => startEdit(t)} className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" title={tx("सम्पादन", "Edit")}>
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button type="button" disabled={busy} onClick={() => void handleDelete(t.code)} className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950" title={tx("हटाउनुहोस्", "Delete")}>
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 px-5 py-3 dark:border-slate-800">
          <button type="button" onClick={onClose} className="btn-secondary">
            {tx("बन्द गर्नुहोस्", "Done")}
          </button>
        </div>
      </div>
    </div>
  );
}
