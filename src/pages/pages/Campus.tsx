import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import BsDateInput from "../components/common/BsDateInput";

/** क्याम्पस प्रोफाइल: पहिले view (मानक विवरण); Edit थिचेमा मात्र फारम खुल्छ */

interface Campus {
  id: string;
  name: string;
  name_en: string | null;
  address: string | null;
  address_en: string | null;
  slogan: string | null;
  slogan_en: string | null;
  affiliated: string | null;
  affiliated_en: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  head_name: string | null;
  established_on: string | null;
  academic_year_start_month: number;
  logo_url: string | null;
}

interface Form {
  name: string;
  name_en: string;
  address: string;
  address_en: string;
  slogan: string;
  slogan_en: string;
  affiliated: string;
  affiliated_en: string;
  phone: string;
  email: string;
  website: string;
  head_name: string;
  established: string;
  start_month: number;
  logo: string;
}

const toForm = (c: Campus): Form => ({
  name: c.name ?? "",
  name_en: c.name_en ?? "",
  address: c.address ?? "",
  address_en: c.address_en ?? "",
  slogan: c.slogan ?? "",
  slogan_en: c.slogan_en ?? "",
  affiliated: c.affiliated ?? "",
  affiliated_en: c.affiliated_en ?? "",
  phone: c.phone ?? "",
  email: c.email ?? "",
  website: c.website ?? "",
  head_name: c.head_name ?? "",
  established: c.established_on ?? "",
  start_month: c.academic_year_start_month ?? 4,
  logo: c.logo_url ?? "",
});

/** फोटो सानो बनाएर (256px) base64 मा राख्ने; ठूलो फाइल हुँदैन */
function resizeImage(file: File, maxSide = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("invalid image"));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("no canvas"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const MONTHS: { ne: string; en: string }[] = [
  { ne: "बैशाख", en: "Baisakh" }, { ne: "जेठ", en: "Jestha" }, { ne: "असार", en: "Ashad" },
  { ne: "साउन", en: "Shrawan" }, { ne: "भदौ", en: "Bhadra" }, { ne: "असोज", en: "Ashwin" },
  { ne: "कार्तिक", en: "Kartik" }, { ne: "मंसिर", en: "Mangsir" }, { ne: "पुष", en: "Poush" },
  { ne: "माघ", en: "Magh" }, { ne: "फागुन", en: "Falgun" }, { ne: "चैत", en: "Chaitra" },
];

export default function Campus() {
  const { tx, lang } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  const [campus, setCampus] = useState<Campus | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("organizations")
      .select("id,name,name_en,address,address_en,slogan,slogan_en,affiliated,affiliated_en,phone,email,website,head_name,established_on,academic_year_start_month,logo_url")
      .eq("id", orgId)
      .maybeSingle();
    setLoading(false);
    if (error) return toast.error(error.message);
    const c = data as Campus | null;
    setCampus(c);
    setForm(c ? toForm(c) : null);
    setEditing(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const startEdit = () => {
    if (!campus) return;
    setForm({ ...toForm(campus), established: campus.established_on || todayIso() });
    setEditing(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || !campus) return;
    if (!form.name.trim()) return toast.error(tx("क्याम्पसको नाम लेख्नुहोस्।", "Enter the campus name."));
    setBusy(true);
    const { error } = await supabase
      .from("organizations")
      .update({
        name: form.name.trim(),
        name_en: form.name_en.trim() || null,
        address: form.address.trim() || null,
        address_en: form.address_en.trim() || null,
        slogan: form.slogan.trim() || null,
        slogan_en: form.slogan_en.trim() || null,
        affiliated: form.affiliated.trim() || null,
        affiliated_en: form.affiliated_en.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        website: form.website.trim() || null,
        head_name: form.head_name.trim() || null,
        established_on: form.established || null,
        established_calendar: "bs",
        academic_year_start_month: form.start_month,
        logo_url: form.logo || null,
      })
      .eq("id", campus.id);
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(tx("क्याम्पस प्रोफाइल सेभ भयो", "Campus profile saved"));
    await load();
  };

  const Item = ({ label, value }: { label: string; value: string }) => (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-base text-slate-900">{value || "—"}</dd>
    </div>
  );

  if (!orgId) return <p className="text-sm text-slate-500">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>;
  if (loading && !campus) return <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>;
  if (!campus || !form) return null;

  const monthName = (n: number) => {
    const m = MONTHS[n - 1];
    return m ? (lang === "ne" ? m.ne : m.en) : String(n);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{tx("क्याम्पस प्रोफाइल", "Campus Profile")}</h1>
        {!editing && (
          <button className="btn" onClick={startEdit}>{tx("सम्पादन", "Edit")}</button>
        )}
      </div>

      {!editing && (
        <div className="card space-y-4">
          {campus.logo_url && <img src={campus.logo_url} alt="" className="h-24 w-24 rounded-xl border border-slate-200 object-contain" />}
          <dl className="grid gap-6 sm:grid-cols-2">
            <Item label={tx("क्याम्पसको नाम (English)", "Campus name (English)")} value={campus.name_en ?? ""} />
            <Item label={tx("क्याम्पसको नाम (नेपाली)", "Campus name (Nepali)")} value={campus.name} />
            <Item label={tx("ठेगाना (English)", "Address (English)")} value={campus.address_en ?? ""} />
            <Item label={tx("ठेगाना (नेपाली)", "Address (Nepali)")} value={campus.address ?? ""} />
            <Item label={tx("स्लोगन (English)", "Slogan (English)")} value={campus.slogan_en ?? ""} />
            <Item label={tx("स्लोगन (नेपाली)", "Slogan (Nepali)")} value={campus.slogan ?? ""} />
            <Item label={tx("संलग्नता (English)", "Affiliated (English)")} value={campus.affiliated_en ?? ""} />
            <Item label={tx("संलग्नता (नेपाली)", "Affiliated (Nepali)")} value={campus.affiliated ?? ""} />
            <Item label={tx("क्याम्पस प्रमुख", "Campus Chief")} value={campus.head_name ?? ""} />
            <Item label={tx("फोन", "Phone")} value={campus.phone ?? ""} />
            <Item label={tx("इमेल", "Email")} value={campus.email ?? ""} />
            <Item label="Website" value={campus.website ?? ""} />
            <Item label={tx("शैक्षिक वर्ष सुरु महिना", "Academic year start month")} value={monthName(campus.academic_year_start_month)} />
            <Item label={tx("स्थापना मिति", "Established on")} value={campus.established_on ? displayDate(campus.established_on, datePref) : ""} />
          </dl>
        </div>
      )}

      {editing && (
        <form onSubmit={save} className="card grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("क्याम्पसको नाम (English)", "Campus name (English)")}</span>
            <input className="field" value={form.name_en} onChange={(e) => setForm({ ...form, name_en: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("क्याम्पसको नाम (नेपाली) *", "Campus name (Nepali) *")}</span>
            <input className="field" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("ठेगाना (English)", "Address (English)")}</span>
            <input className="field" value={form.address_en} onChange={(e) => setForm({ ...form, address_en: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("ठेगाना (नेपाली)", "Address (Nepali)")}</span>
            <input className="field" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("स्लोगन (English)", "Slogan (English)")}</span>
            <input className="field" value={form.slogan_en} onChange={(e) => setForm({ ...form, slogan_en: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("स्लोगन (नेपाली)", "Slogan (Nepali)")}</span>
            <input className="field" value={form.slogan} onChange={(e) => setForm({ ...form, slogan: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("संलग्नता (English)", "Affiliated (English)")}</span>
            <input className="field" value={form.affiliated_en} onChange={(e) => setForm({ ...form, affiliated_en: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("संलग्नता (नेपाली)", "Affiliated (Nepali)")}</span>
            <input className="field" value={form.affiliated} onChange={(e) => setForm({ ...form, affiliated: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("क्याम्पस प्रमुख", "Campus Chief")}</span>
            <input className="field" value={form.head_name} onChange={(e) => setForm({ ...form, head_name: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("फोन", "Phone")}</span>
            <input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("इमेल", "Email")}</span>
            <input className="field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Website</span>
            <input className="field" type="url" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">{tx("शैक्षिक वर्ष सुरु महिना", "Academic year start month")}</span>
            <select className="field" value={form.start_month} onChange={(e) => setForm({ ...form, start_month: Number(e.target.value) })}>
              {MONTHS.map((m, i) => <option key={m.en} value={i + 1}>{lang === "ne" ? m.ne : m.en}</option>)}
            </select>
          </label>
          <div className="sm:col-span-2 space-y-2">
            <div className="text-sm font-medium">{tx("क्याम्पसको फोटो / लोगो", "Campus photo / logo")}</div>
            {form.logo && <img src={form.logo} alt="" className="h-24 w-24 rounded-xl border border-slate-200 object-contain" />}
            <div className="flex flex-wrap gap-2">
              <input
                type="file"
                accept="image/*"
                className="text-sm"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    const data = await resizeImage(file);
                    setForm({ ...form, logo: data });
                  } catch {
                    toast.error(tx("फोटो पढ्न सकिएन।", "Could not read the image."));
                  }
                }}
              />
              {form.logo && <button type="button" className="btn-ghost text-xs" onClick={() => setForm({ ...form, logo: "" })}>{tx("फोटो हटाउनुहोस्", "Remove photo")}</button>}
            </div>
          </div>
          <div className="sm:col-span-2">
            <BsDateInput label={tx("स्थापना मिति", "Established on")} value={form.established} onChange={(iso) => setForm({ ...form, established: iso })} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn" disabled={busy}>{tx("सेभ गर्नुहोस्", "Save")}</button>
            <button type="button" className="btn-ghost" onClick={() => { setEditing(false); setForm(toForm(campus)); }}>{tx("रद्द", "Cancel")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
