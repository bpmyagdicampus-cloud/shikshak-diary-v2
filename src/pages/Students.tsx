import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { supabase } from "../lib/supabase";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { asRows, writeOp } from "../lib/crud";
import { downloadStudentTemplate, parseStudentFile, type ImportRow } from "../lib/studentsExcel";
import EntryRow, { InlineEdit } from "../components/EntryRow";
import type { ItemAction } from "../components/ItemMenu";

/** सेटअप → विद्यार्थी: नामावली, थप्ने, Excel import, ID, लगइन माग, SQC प्रतिनिधि */

interface ClassLite { id: string; name: string }
interface SectionLite { id: string; name: string; class_id: string }
interface StudentRow {
  id: string;
  code: string;
  name: string;
  roll: string;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  loginRequested: boolean;
  hasLogin: boolean;
  active: boolean;
  sectionId: string | null;
  classLabel: string;
  sectionLabel: string;
  isSqcRep: boolean;
}

interface Draft {
  name: string;
  roll: string;
  address: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  classId: string;
  sectionId: string;
  loginRequested: boolean;
}

const blank = (): Draft => ({ name: "", roll: "", address: "", phone: "", guardianName: "", guardianPhone: "", classId: "", sectionId: "", loginRequested: false });

export default function Students() {
  const { tx } = useT();
  const { can } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);

  const [yearId, setYearId] = useState<string | null>(null);
  const [classes, setClasses] = useState<ClassLite[]>([]);
  const [sections, setSections] = useState<SectionLite[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<Draft>(blank);
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [importRows, setImportRows] = useState<{ row: ImportRow; error: string | null }[] | null>(null);
  const [search, setSearch] = useState("");

  const canEdit = can.campusAdmin || can.deptHead;

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    const y = await supabase.from("academic_years").select("id").eq("org_id", orgId).eq("is_active", true).is("archived_at", null).maybeSingle();
    const yId = (y.data as { id: string } | null)?.id ?? null;
    setYearId(yId);

    let cls: ClassLite[] = [];
    let secs: SectionLite[] = [];
    if (yId) {
      const c = await supabase.from("classes").select("id,name").eq("org_id", orgId).eq("academic_year_id", yId).is("archived_at", null).order("name");
      cls = asRows<ClassLite>(c.data);
      if (cls.length) {
        const s = await supabase.from("sections").select("id,name,class_id").in("class_id", cls.map((x) => x.id)).is("archived_at", null).order("name");
        secs = asRows<SectionLite>(s.data);
      }
    }
    setClasses(cls);
    setSections(secs);

    const st = await supabase
      .from("students")
      .select("id,student_code,full_name,roll_no,address,phone,guardian_name,guardian_phone,login_requested,user_id,is_active")
      .eq("org_id", orgId)
      .order("student_code");
    if (st.error) toast.error(st.error.message);
    const rows = asRows<{ id: string; student_code: string; full_name: string; roll_no: string | null; address: string; phone: string; guardian_name: string; guardian_phone: string; login_requested: boolean; user_id: string | null; is_active: boolean }>(st.data);
    const ids = rows.map((r) => r.id);
    const ss = ids.length
      ? await supabase.from("section_students").select("student_id,section_id,is_sqc_rep").in("student_id", ids)
      : { data: [], error: null };
    const link = new Map<string, { section_id: string; is_sqc_rep: boolean }>();
    asRows<{ student_id: string; section_id: string; is_sqc_rep: boolean }>(ss.data).forEach((x) => link.set(x.student_id, { section_id: x.section_id, is_sqc_rep: x.is_sqc_rep }));

    setStudents(
      rows.map((r) => {
        const l = link.get(r.id) ?? null;
        const sec = l ? secs.find((x) => x.id === l.section_id) : undefined;
        const cl = sec ? cls.find((x) => x.id === sec.class_id) : undefined;
        return {
          id: r.id,
          code: r.student_code,
          name: r.full_name,
          roll: r.roll_no ?? "",
          address: r.address,
          phone: r.phone,
          guardianName: r.guardian_name,
          guardianPhone: r.guardian_phone,
          loginRequested: r.login_requested,
          hasLogin: !!r.user_id,
          active: r.is_active,
          sectionId: l?.section_id ?? null,
          classLabel: cl?.name ?? "",
          sectionLabel: sec?.name ?? "",
          isSqcRep: l?.is_sqc_rep ?? false,
        };
      })
    );
    setLoading(false);
  }, [orgId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nextCode = async (): Promise<string> => {
    const { data } = await supabase.from("students").select("student_code").eq("org_id", orgId ?? "");
    const max = asRows<{ student_code: string }>(data).reduce((m, r) => Math.max(m, Number(r.student_code.replace(/\D/g, "")) || 0), 0);
    return `ST${String(max + 1).padStart(5, "0")}`;
  };

  const sectionsOf = (classId: string) => sections.filter((s) => s.class_id === classId);

  const addStudent = async (e: FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    if (!draft.name.trim()) return toast.error(tx("नाम लेख्नुहोस्।", "Enter the name."));
    setBusy(true);
    const code = await nextCode();
    const ins = await supabase
      .from("students")
      .insert({
        org_id: orgId,
        student_code: code,
        full_name: draft.name.trim(),
        roll_no: draft.roll.trim() || null,
        address: draft.address.trim(),
        phone: draft.phone.trim(),
        guardian_name: draft.guardianName.trim(),
        guardian_phone: draft.guardianPhone.trim(),
        login_requested: draft.loginRequested,
      })
      .select("id")
      .single();
    if (ins.error) {
      setBusy(false);
      return toast.error(ins.error.message);
    }
    const sid = (ins.data as { id: string }).id;
    if (draft.sectionId) {
      const link = await supabase.from("section_students").insert({ section_id: draft.sectionId, student_id: sid });
      if (link.error) toast.error(link.error.message);
    }
    setBusy(false);
    toast.success(tx("विद्यार्थी थपियो", "Student added"));
    setDraft(blank());
    setAddOpen(false);
    await refresh();
  };

  const saveEdit = async () => {
    if (!editId) return;
    setBusy(true);
    const ok = await writeOp(
      () =>
        supabase
          .from("students")
          .update({
            full_name: editDraft.name.trim(),
            roll_no: editDraft.roll.trim() || null,
            address: editDraft.address.trim(),
            phone: editDraft.phone.trim(),
            guardian_name: editDraft.guardianName.trim(),
            guardian_phone: editDraft.guardianPhone.trim(),
          })
          .eq("id", editId),
      tx("सेभ भयो", "Saved")
    );
    setBusy(false);
    if (ok) {
      setEditId(null);
      await refresh();
    }
  };

  const patch = async (id: string, values: Record<string, unknown>, okMsg: string) => {
    setBusy(true);
    await writeOp(() => supabase.from("students").update(values).eq("id", id), okMsg);
    setBusy(false);
    await refresh();
  };

  /** SQC प्रतिनिधि (कक्षामा अधिकतम २) — database ले सीमा जाँच्छ */
  const toggleSqc = async (s: StudentRow) => {
    if (!s.sectionId) return toast.error(tx("पहिले कक्षा/सेक्सन तोक्नुहोस्।", "Assign a class and section first."));
    setBusy(true);
    const res = await supabase
      .from("section_students")
      .update({ is_sqc_rep: !s.isSqcRep })
      .eq("section_id", s.sectionId)
      .eq("student_id", s.id);
    setBusy(false);
    if (res.error) return toast.error(res.error.message);
    toast.success(s.isSqcRep ? tx("SQC प्रतिनिधि हटाइयो", "SQC representative removed") : tx("SQC प्रतिनिधि बनाइयो", "Marked as SQC representative"));
    await refresh();
  };

  const removeStudent = async (s: StudentRow) => {
    if (!confirm(tx(`${s.name} (${s.code}) हटाउने?`, `Delete ${s.name} (${s.code})?`))) return;
    setBusy(true);
    await writeOp(() => supabase.from("students").delete().eq("id", s.id), tx("हटाइयो", "Deleted"));
    setBusy(false);
    await refresh();
  };

  const onFile = async (file: File) => {
    try {
      const rows = await parseStudentFile(file);
      const existing = new Map<string, Set<string>>(); // section -> rolls
      const sectionRolls = await supabase
        .from("section_students")
        .select("section_id,students(roll_no)");
      asRows<{ section_id: string; students: { roll_no: string | null } | null }>(sectionRolls.data).forEach((x) => {
        const set = existing.get(x.section_id) ?? new Set<string>();
        if (x.students?.roll_no) set.add(x.students.roll_no);
        existing.set(x.section_id, set);
      });
      const seen = new Set<string>();
      const checked = rows.map((row) => {
        let error: string | null = null;
        const cls = classes.find((c) => c.name.trim().toLowerCase() === row.className.trim().toLowerCase());
        if (!row.name) error = tx("नाम खाली छ", "Name is empty");
        else if (!cls) error = tx(`कक्षा भेटिएन: ${row.className || "—"}`, `Class not found: ${row.className || "—"}`);
        else {
          const secs = sectionsOf(cls.id);
          const sec = row.sectionName
            ? secs.find((s) => s.name.trim().toLowerCase() === row.sectionName.trim().toLowerCase())
            : secs.length === 1 ? secs[0] : undefined;
          if (!sec) error = tx("सेक्सन छनोट गर्नुहोस्", "Select the section");
          else if (row.rollNo) {
            const key = `${sec.id}|${row.rollNo}`;
            if (existing.get(sec.id)?.has(row.rollNo) || seen.has(key)) error = tx("यो सेक्सनमा रोल नं दोहोरिन्छ", "Roll number already used in this section");
            seen.add(key);
          }
        }
        return { row, error };
      });
      setImportRows(checked);
    } catch {
      toast.error(tx("फाइल पढ्न सकिएन। Excel वा CSV छान्नुहोस्।", "Could not read the file. Choose an Excel or CSV file."));
    }
  };

  const runImport = async () => {
    if (!importRows || !orgId) return;
    const valid = importRows.filter((x) => !x.error);
    if (!valid.length) return toast.error(tx("आयात गर्न मिल्ने पङ्क्ति छैन।", "No valid rows to import."));
    setBusy(true);
    const { data } = await supabase.from("students").select("student_code").eq("org_id", orgId);
    let n = asRows<{ student_code: string }>(data).reduce((m, r) => Math.max(m, Number(r.student_code.replace(/\D/g, "")) || 0), 0);
    const toInsert = valid.map(({ row }) => {
      n += 1;
      return {
        org_id: orgId,
        student_code: `ST${String(n).padStart(5, "0")}`,
        full_name: row.name,
        roll_no: row.rollNo || null,
        address: row.address,
        phone: row.phone,
        guardian_name: row.guardianName,
        guardian_phone: row.guardianPhone,
        login_requested: row.loginRequested,
      };
    });
    const ins = await supabase.from("students").insert(toInsert).select("id,student_code");
    if (ins.error) {
      setBusy(false);
      return toast.error(ins.error.message);
    }
    const byCode = new Map(asRows<{ id: string; student_code: string }>(ins.data).map((x) => [x.student_code, x.id]));
    const links = valid.map(({ row }, i) => {
      const cls = classes.find((c) => c.name.trim().toLowerCase() === row.className.trim().toLowerCase())!;
      const secs = sectionsOf(cls.id);
      const sec = row.sectionName ? secs.find((s) => s.name.trim().toLowerCase() === row.sectionName.trim().toLowerCase())! : secs[0];
      return { section_id: sec.id, student_id: byCode.get(toInsert[i].student_code)! };
    });
    const link = await supabase.from("section_students").insert(links);
    setBusy(false);
    if (link.error) return toast.error(link.error.message);
    toast.success(tx(`${valid.length} विद्यार्थी आयात भयो`, `${valid.length} students imported`));
    setImportRows(null);
    await refresh();
  };

  const actionsFor = (s: StudentRow): ItemAction[] => {
    const base: ItemAction[] = [{ label: tx("हेर्नुहोस्", "View"), onClick: () => setViewId(viewId === s.id ? null : s.id) }];
    if (!canEdit) return base;
    return [
      ...base,
      {
        label: tx("सम्पादन", "Edit"),
        onClick: () => {
          setEditId(s.id);
          setEditDraft({ ...blank(), name: s.name, roll: s.roll, address: s.address, phone: s.phone, guardianName: s.guardianName, guardianPhone: s.guardianPhone });
        },
      },
      { label: s.isSqcRep ? tx("SQC प्रतिनिधि हटाउनुहोस्", "Remove SQC representative") : tx("SQC प्रतिनिधि बनाउनुहोस्", "Make SQC representative"), onClick: () => void toggleSqc(s) },
      {
        label: s.loginRequested ? tx("लगइन माग रद्द", "Cancel login request") : tx("लगइन माग्नुहोस्", "Request login"),
        onClick: () => void patch(s.id, { login_requested: !s.loginRequested }, tx("सेभ भयो", "Saved")),
      },
      {
        label: s.active ? tx("निष्क्रिय गर्नुहोस्", "Deactivate") : tx("सक्रिय गर्नुहोस्", "Activate"),
        onClick: () => void patch(s.id, { is_active: !s.active }, tx("सेभ भयो", "Saved")),
      },
      { label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void removeStudent(s) },
    ];
  };

  const q = search.trim().toLowerCase();
  const visible = students.filter((s) => !q || s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q));

  if (!orgId) return <p className="text-sm text-slate-500">{tx("क्याम्पस छनोट गर्नुहोस्।", "Select a campus.")}</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tx("Students", "विद्यार्थी")}</h1>
          <p className="text-sm text-slate-500">
            {tx("प्रत्येक विद्यार्थीको फरक ID हुन्छ। एक-एक गरी थप्नुहोस्, वा Excel फाइल import गर्नुहोस्।", "Each student has a unique ID. Add one by one, or import an Excel file.")}
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button className="btn-ghost text-sm" onClick={downloadStudentTemplate}>{tx("Excel टेम्प्लेट", "Excel template")}</button>
            <label className="btn-ghost cursor-pointer text-sm">
              {tx("Excel import", "Import Excel")}
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
            </label>
            <button className="btn text-sm" onClick={() => setAddOpen((v) => !v)}>{addOpen ? tx("बन्द गर्नुहोस्", "Close") : tx("+ नयाँ विद्यार्थी", "+ Add student")}</button>
          </div>
        )}
      </div>

      {!yearId && <p className="text-sm text-amber-700">{tx("सक्रिय शैक्षिक वर्ष छैन।", "No active academic year.")}</p>}

      {importRows && (
        <div className="card space-y-3">
          <div className="font-semibold">
            {tx(`Preview: ${importRows.filter((x) => !x.error).length} valid, ${importRows.filter((x) => x.error).length} with errors`, `Preview: ${importRows.filter((x) => !x.error).length} valid, ${importRows.filter((x) => x.error).length} with errors`)}
          </div>
          <div className="max-h-64 overflow-auto rounded border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50"><tr><th className="p-2">Row</th><th className="p-2">Name</th><th className="p-2">Roll</th><th className="p-2">Class</th><th className="p-2">Section</th><th className="p-2">Status</th></tr></thead>
              <tbody>
                {importRows.map((x) => (
                  <tr key={x.row.line} className={x.error ? "bg-red-50" : ""}>
                    <td className="p-2">{x.row.line}</td>
                    <td className="p-2">{x.row.name}</td>
                    <td className="p-2">{x.row.rollNo}</td>
                    <td className="p-2">{x.row.className}</td>
                    <td className="p-2">{x.row.sectionName}</td>
                    <td className="p-2">{x.error ?? tx("ठिक छ", "OK")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button className="btn" disabled={busy} onClick={() => void runImport()}>{tx("मान्य पङ्क्ति import गर्नुहोस्", "Import valid rows")}</button>
            <button className="btn-ghost" onClick={() => setImportRows(null)}>{tx("रद्द", "Cancel")}</button>
          </div>
        </div>
      )}

      {canEdit && addOpen && (
        <form onSubmit={addStudent} className="card grid gap-3 sm:grid-cols-2">
          <input className="field" required placeholder={tx("पूरा नाम", "Full name")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className="field" placeholder={tx("रोल नं", "Roll no")} value={draft.roll} onChange={(e) => setDraft({ ...draft, roll: e.target.value })} />
          <input className="field" placeholder={tx("ठेगाना", "Address")} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
          <input className="field" placeholder={tx("फोन", "Phone")} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          <input className="field" placeholder={tx("अभिभावकको नाम", "Guardian name")} value={draft.guardianName} onChange={(e) => setDraft({ ...draft, guardianName: e.target.value })} />
          <input className="field" placeholder={tx("अभिभावकको फोन", "Guardian phone")} value={draft.guardianPhone} onChange={(e) => setDraft({ ...draft, guardianPhone: e.target.value })} />
          <select className="field" value={draft.classId} onChange={(e) => setDraft({ ...draft, classId: e.target.value, sectionId: "" })}>
            <option value="">{tx("कक्षा छान्नुहोस्", "Select class")}</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="field" value={draft.sectionId} disabled={!draft.classId} onChange={(e) => setDraft({ ...draft, sectionId: e.target.value })}>
            <option value="">{tx("सेक्सन छान्नुहोस् (वैकल्पिक)", "Select section (optional)")}</option>
            {sectionsOf(draft.classId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={draft.loginRequested} onChange={(e) => setDraft({ ...draft, loginRequested: e.target.checked })} />
            {tx("लगइन माग गरिएको (यो विद्यार्थीलाई लगइन दिने)", "Login requested (give this student a login)")}
          </label>
          <div className="sm:col-span-2"><button className="btn" disabled={busy}>{tx("विद्यार्थी सेभ गर्नुहोस्", "Save student")}</button></div>
        </form>
      )}

      <input className="field max-w-sm" placeholder={tx("नाम, ID वा रोल नंले खोज्नुहोस्", "Search by name, ID or roll no")} value={search} onChange={(e) => setSearch(e.target.value)} />

      {loading && <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>}

      <div className="space-y-3">
        {visible.map((s) => (
          <EntryRow key={s.id} title={`${s.code} · ${s.name}`} archived={!s.active} actions={actionsFor(s)}>
            <div className="flex flex-wrap gap-2 text-xs text-slate-500">
              {s.classLabel && <span className="rounded bg-slate-100 px-2 py-0.5">{s.classLabel}{s.sectionLabel ? ` · ${s.sectionLabel}` : ""}</span>}
              {s.roll && <span>{tx("रोल", "Roll")}: {s.roll}</span>}
              {s.isSqcRep && <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800">{tx("SQC प्रतिनिधि", "SQC representative")}</span>}
              {s.loginRequested && <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">{tx("लगइन माग गरिएको", "Login requested")}</span>}
              {s.hasLogin && <span className="rounded bg-slate-200 px-2 py-0.5">{tx("लगइन छ", "Has login")}</span>}
            </div>
            {viewId === s.id && (
              <dl className="grid gap-2 border-t border-slate-200 pt-3 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-slate-500">{tx("ठेगाना", "Address")}</dt><dd>{s.address || "—"}</dd></div>
                <div><dt className="text-xs text-slate-500">{tx("फोन", "Phone")}</dt><dd>{s.phone || "—"}</dd></div>
                <div><dt className="text-xs text-slate-500">{tx("अभिभावक", "Guardian")}</dt><dd>{s.guardianName || "—"}</dd></div>
                <div><dt className="text-xs text-slate-500">{tx("अभिभावकको फोन", "Guardian phone")}</dt><dd>{s.guardianPhone || "—"}</dd></div>
              </dl>
            )}
            {editId === s.id && (
              <InlineEdit onSave={() => void saveEdit()} onCancel={() => setEditId(null)} busy={busy}>
                <input className="field" value={editDraft.name} onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })} />
                <input className="field" value={editDraft.roll} onChange={(e) => setEditDraft({ ...editDraft, roll: e.target.value })} />
                <input className="field" value={editDraft.phone} onChange={(e) => setEditDraft({ ...editDraft, phone: e.target.value })} />
                <input className="field" value={editDraft.address} onChange={(e) => setEditDraft({ ...editDraft, address: e.target.value })} />
                <input className="field" value={editDraft.guardianName} onChange={(e) => setEditDraft({ ...editDraft, guardianName: e.target.value })} />
                <input className="field" value={editDraft.guardianPhone} onChange={(e) => setEditDraft({ ...editDraft, guardianPhone: e.target.value })} />
              </InlineEdit>
            )}
          </EntryRow>
        ))}
        {!loading && visible.length === 0 && <p className="text-sm text-slate-500">{tx("अहिलेसम्म कुनै विद्यार्थी छैन।", "No students yet.")}</p>}
      </div>
    </div>
  );
}
