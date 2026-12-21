import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAllowedOrgs } from "../lib/orgs";
import OrgSelect from "../components/OrgSelect";
import NewUserForm from "../components/NewUserForm";
import { useAuth } from "../lib/auth";
import { useT } from "../lib/i18n";
import EmptyState from "../components/common/EmptyState";
import DateField from "../components/common/DateField";

type Dept = { id: string; name: string; name_en?: string | null };
type Row = {
  id: string;
  user_id: string;
  role: string;
  department_id: string | null;
  is_active: boolean;
  can_view?: boolean;
  can_edit?: boolean;
  can_delete?: boolean;
  full_name: string;
  email: string | null;
  phone: string | null;
  address: string;
  designation: string;
  qualification: string;
  joined_on: string | null;
};

const ROLE_KEYS = ["admin", "department_head", "teacher", "student"] as const;

/** manage-user Edge Function को कल (त्रुटि सन्देश सहित) */
async function manage(body: Record<string, unknown>): Promise<{ data: any; error: string | null }> {
  const { data, error } = await supabase.functions.invoke("manage-user", { body });
  if (error) {
    try {
      const j = await (error as any).context.json();
      return { data: null, error: j.error ?? error.message };
    } catch {
      return { data: null, error: error.message };
    }
  }
  if (data?.error) return { data: null, error: data.error };
  return { data, error: null };
}

export default function Members() {
  const { tx, pick } = useT();
  const { orgs, ready, defaultOrgId } = useAllowedOrgs();
  const { can } = useAuth();
  const [orgId, setOrgId] = useState("");
  const [depts, setDepts] = useState<Dept[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [selId, setSelId] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetPw, setResetPw] = useState<string | null>(null);

  // फारमका मान (चयन गरिएको सदस्यबाट)
  const [fName, setFName] = useState("");
  const [fPhone, setFPhone] = useState("");
  const [fAddress, setFAddress] = useState("");
  const [fDesig, setFDesig] = useState("");
  const [fQual, setFQual] = useState("");
  const [fJoined, setFJoined] = useState("");
  const [fEmail, setFEmail] = useState("");
  const [fRole, setFRole] = useState<string>("teacher");
  const [fDept, setFDept] = useState("");
  const [fActive, setFActive] = useState(true);
  const [fCanView, setFCanView] = useState(true);
  const [fCanEdit, setFCanEdit] = useState(true);
  const [fCanDelete, setFCanDelete] = useState(false);

  useEffect(() => {
    if (ready && defaultOrgId) setOrgId(defaultOrgId);
  }, [ready, defaultOrgId]);

  const load = async (id: string) => {
    const [d, m] = await Promise.all([
      supabase.from("departments").select("id,name,name_en").eq("org_id", id).order("name"),
      supabase.from("memberships").select("id,user_id,role,department_id,is_active,can_view,can_edit,can_delete").eq("org_id", id).order("created_at"),
    ]);
    setDepts((d.data ?? []) as Dept[]);
    if (m.error) {
      setRows([]);
      return setMsg(m.error.message);
    }
    const mem = (m.data ?? []) as { id: string; user_id: string; role: string; department_id: string | null; is_active: boolean; can_view?: boolean; can_edit?: boolean; can_delete?: boolean }[];
    const ids = [...new Set(mem.map((x) => x.user_id))];
    const { data: profs, error: pErr } = ids.length
      ? await supabase.from("profiles").select("id,full_name,email,phone,address,designation,qualification,joined_on").in("id", ids)
      : { data: [], error: null };
    if (pErr) setMsg(pErr.message);
    const byId = new Map(((profs ?? []) as { id: string; full_name: string; email: string | null; phone: string | null; address: string; designation: string; qualification: string; joined_on: string | null }[]).map((p) => [p.id, p]));
    setRows(
      mem.map((x) => ({
        ...x,
        full_name: byId.get(x.user_id)?.full_name ?? "",
        email: byId.get(x.user_id)?.email ?? null,
        phone: byId.get(x.user_id)?.phone ?? null,
        address: byId.get(x.user_id)?.address ?? "",
        designation: byId.get(x.user_id)?.designation ?? "",
        qualification: byId.get(x.user_id)?.qualification ?? "",
        joined_on: byId.get(x.user_id)?.joined_on ?? null,
      }))
    );
  };

  useEffect(() => {
    if (orgId) void load(orgId);
  }, [orgId]);

  const select = (r: Row) => {
    setSelId(r.id);
    setOk(false);
    setMsg("");
    setResetPw(null);
    setFName(r.full_name);
    setFPhone(r.phone ?? "");
    setFAddress(r.address);
    setFDesig(r.designation);
    setFQual(r.qualification);
    setFJoined(r.joined_on ?? "");
    setFEmail(r.email ?? "");
    setFRole(r.role);
    setFDept(r.department_id ?? "");
    setFActive(r.is_active);
    setFCanView(r.can_view !== false);
    setFCanEdit(r.can_edit !== false);
    setFCanDelete(!!r.can_delete);
  };

  const sel = rows.find((r) => r.id === selId) ?? null;
  const deptName = (id: string | null) => {
    const d = depts.find((x) => x.id === id);
    return d ? pick(d.name, d.name_en) : "—";
  };
  const roleLabel = (r: string) =>
    ({
      admin: tx("एडमिन", "Admin"),
      department_head: tx("विभाग प्रमुख", "Department head"),
      teacher: tx("शिक्षक", "Teacher"),
      student: tx("विद्यार्थी", "Student"),
    } as Record<string, string>)[r] ?? r;

  const run = async (label: string, body: Record<string, unknown>, after?: (data: any) => void) => {
    setBusy(true);
    setMsg("");
    setOk(false);
    const { data, error } = await manage(body);
    setBusy(false);
    if (error) return setMsg(error);
    setOk(true);
    setMsg(label);
    if (after) after(data);
    await load(orgId);
  };

  const saveAll = async () => {
    if (!sel) return;
    const needsDept = fRole === "department_head" || fRole === "teacher";
    if (needsDept && !fDept) return setMsg(tx("विभाग छान्नुहोस्।", "Select a department."));
    setBusy(true);
    setMsg("");
    setOk(false);
    const steps: (() => Promise<string | null>)[] = [
      async () => (await manage({ action: "update_profile", user_id: sel.user_id, full_name: fName, phone: fPhone })).error,
      async () => (await supabase.from("profiles").update({ address: fAddress.trim(), designation: fDesig.trim(), qualification: fQual.trim(), joined_on: fJoined || null }).eq("id", sel.user_id)).error?.message ?? null,
      async () => (fEmail !== (sel.email ?? "") ? (await manage({ action: "update_email", user_id: sel.user_id, email: fEmail })).error : null),
      async () => (await manage({ action: "set_membership", membership_id: sel.id, role: fRole, department_id: needsDept ? fDept : null, is_active: fActive })).error,
      async () => {
        const pRes = await supabase.from("memberships").update({ can_view: fCanView, can_edit: fCanEdit, can_delete: fCanDelete }).eq("id", sel.id);
        return pRes.error && !/can_view|can_edit|can_delete/i.test(pRes.error.message) ? pRes.error.message : null;
      },
    ];
    for (const step of steps) {
      const err = await step();
      if (err) { setBusy(false); return setMsg(err); }
    }
    setBusy(false);
    setOk(true);
    setMsg(tx("सबै विवरण सेभ भयो", "All details saved"));
    await load(orgId);
  };

  const resetPassword = () => {
    if (!sel) return;
    if (!confirm(tx("यो user को पासवर्ड रिसेट गर्ने?", "Reset this user's password?"))) return;
    return run(tx("पासवर्ड रिसेट भयो", "Password reset"), { action: "reset_password", user_id: sel.user_id, org_id: orgId }, (d) =>
      setResetPw(d.temporary_password)
    );
  };

  const removeMember = () => {
    if (!sel) return;
    if (!confirm(tx("यो सदस्यता हटाउने?", "Remove this membership?"))) return;
    return run(tx("सदस्यता हटाइयो", "Membership removed"), { action: "delete_membership", membership_id: sel.id }, () => setSelId(null));
  };

  const inputCls = "field";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{tx("सदस्य र भूमिका", "Members & roles")}</h1>
        <button className="btn" onClick={() => setShowNew((v) => !v)}>
          {showNew ? tx("फारम बन्द गर्नुहोस्", "Close form") : tx("नयाँ user बनाउनुहोस्", "Create new user")}
        </button>
      </div>

      <OrgSelect orgs={orgs} value={orgId} onChange={setOrgId} />

      {showNew && orgId && (
        <NewUserForm orgId={orgId} depts={depts} allowAdmin={can.superAdmin} onDone={() => void load(orgId)} />
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
        {/* सूची */}
        <div className="space-y-2">
          {!rows.length && (
            <EmptyState
              title={tx("यस क्याम्पसमा कुनै सदस्य छैन।", "No members in this campus.")}
              hint={tx("माथिको \"Create new user\" बटनबाट नयाँ खाता बनाउनुहोस्। शिक्षकलाई पढाउने कक्षा-विषय Setup → विषय बाट तोक्नुहोस्।", "Use \"Create new user\" above to add an account. Assign teaching subjects from Setup → Subjects.")}
            />
          )}
          {rows.map((r) => (
            <button
              key={r.id}
              onClick={() => select(r)}
              className={`card block w-full text-left ${selId === r.id ? "border-brand ring-1 ring-brand" : ""} ${r.is_active ? "" : "opacity-60"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold">{r.full_name || r.email || "—"}</div>
                <span className="helper">{r.is_active ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}</span>
              </div>
              <div className="helper">
                {r.email} · {roleLabel(r.role)} · {deptName(r.department_id)}
              </div>
            </button>
          ))}
        </div>

        {/* विवरण र सम्पादन */}
        <div>
          {!sel ? (
            <EmptyState compact title={tx("सूचीबाट सदस्य छान्नुहोस्।", "Select a member from the list.")} hint={tx("विवरण हेर्न, भूमिका/विभाग परिवर्तन गर्न, वा निष्क्रिय गर्न सदस्यमा क्लिक गर्नुहोस्।", "Click a member to view, change role or department, or deactivate.")} />
          ) : (
            <div className="card space-y-4">
              <div className="font-semibold">{tx("सदस्यको विवरण", "Member details")}</div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("पूरा नाम", "Full name")}</span>
                  <input className={inputCls} value={fName} onChange={(e) => setFName(e.target.value)} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("फोन", "Phone")}</span>
                  <input className={inputCls} value={fPhone} onChange={(e) => setFPhone(e.target.value)} />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium">{tx("ठेगाना", "Address")}</span>
                  <input className={inputCls} value={fAddress} onChange={(e) => setFAddress(e.target.value)} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("पद", "Designation")}</span>
                  <input className={inputCls} value={fDesig} onChange={(e) => setFDesig(e.target.value)} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("योग्यता", "Qualification")}</span>
                  <input className={inputCls} value={fQual} onChange={(e) => setFQual(e.target.value)} />
                </label>
                <div className="sm:col-span-2">
                  <DateField id="member-joined" label={tx("नियुक्ति मिति", "Joined on")} value={fJoined} onChange={setFJoined} />
                </div>
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1 block font-medium">{tx("लगइन इमेल", "Login email")}</span>
                  <input className={inputCls} type="email" value={fEmail} onChange={(e) => setFEmail(e.target.value)} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("भूमिका (यो क्याम्पसमा)", "Role (this campus)")}</span>
                  <select className={inputCls} value={fRole} onChange={(e) => setFRole(e.target.value)} disabled={!can.superAdmin && fRole === "admin"}>
                    {ROLE_KEYS.filter((k) => k !== "admin" || can.superAdmin).map((k) => (
                      <option key={k} value={k}>{roleLabel(k)}</option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium">{tx("विभाग", "Department")}</span>
                  <select className={inputCls} value={fDept} onChange={(e) => setFDept(e.target.value)}>
                    <option value="">{tx("छान्नुहोस्", "Select")}</option>
                    {depts.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>)}
                  </select>
                </label>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:col-span-2 dark:border-slate-700 dark:bg-slate-800/40">
                  <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {tx("पहुँच र अनुमति (Permissions)", "Access & Permissions")}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input type="checkbox" checked={fActive} onChange={(e) => setFActive(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                      {tx("सक्रिय", "Active")}
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input type="checkbox" checked={fCanView} onChange={(e) => setFCanView(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                      {tx("हेर्ने (View)", "View")}
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input type="checkbox" checked={fCanEdit} onChange={(e) => setFCanEdit(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                      {tx("सम्पादन (Edit)", "Edit")}
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
                      <input type="checkbox" checked={fCanDelete} onChange={(e) => setFCanDelete(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-rose-600" />
                      {tx("मेटाउने (Delete)", "Delete")}
                    </label>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="helper">{tx("सबै परिवर्तन एकैपटक सेभ हुन्छन्।", "All changes are saved together.")}</p>
                <button className="btn min-h-[44px] sm:min-h-[40px]" disabled={busy} onClick={() => void saveAll()}>{tx("सबै विवरण सेभ गर्नुहोस्", "Save all details")}</button>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
                <button className="btn-ghost text-sm" disabled={busy} onClick={() => void resetPassword()}>{tx("पासवर्ड रिसेट", "Reset password")}</button>
                <button className="btn-ghost text-sm text-red-600" disabled={busy} onClick={() => void removeMember()}>{tx("सदस्यता हटाउनुहोस्", "Remove membership")}</button>
              </div>

              {resetPw && (
                <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
                  <div>{tx("नयाँ अस्थायी पासवर्ड (नोट गर्नुहोस्):", "New temporary password (note it now):")}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-white px-2 py-1 font-mono">{resetPw}</code>
                    <button className="btn-ghost text-xs" onClick={() => void navigator.clipboard?.writeText(resetPw)}>{tx("कपी", "Copy")}</button>
                    <button className="btn-ghost text-xs" onClick={() => setResetPw(null)}>{tx("बन्द", "Close")}</button>
                  </div>
                </div>
              )}

              {msg && <p className={`text-sm ${ok ? "text-emerald-700" : "text-red-600"}`}>{msg}</p>}
            </div>
          )}
          {!sel && msg && <p className="mt-2 text-sm text-red-600">{msg}</p>}
        </div>
      </div>
    </div>
  );
}
