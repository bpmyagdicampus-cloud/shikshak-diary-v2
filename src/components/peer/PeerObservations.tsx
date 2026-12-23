import { useEffect, useMemo, useState } from "react";
import { usePersistedModal } from "../../hooks/usePersistedModal";
import { toast } from "sonner";
import { Plus, AlertTriangle, RefreshCw, Users } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { peerSchema, fieldErrors } from "../../lib/validators";
import { gradeOf, percentOf, MAX_SCORE } from "../../lib/peerScore";
import { usePeerObservations, emptyPeer, loadPeerForm, loadOrgTeachers, type PeerForm, type PeerRow } from "../../hooks/usePeerObservations";
import RecordModal from "../common/RecordModal";
import EmptyState from "../common/EmptyState";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import PeerObservationForm from "./PeerObservationForm";
import PeerObservationPrint from "./PeerObservationPrint";
import { useSetupOptions } from "../../hooks/useSetupOptions";

/** Peer observation: मैले गरेका र मलाई गरिएका अवलोकन; हेर्ने/सच्याउने/मेटाउने; उत्तर पठाउने */

type View = "conducted" | "received";
type Modal = { mode: "new" | "edit" | "view" | "reply"; id: string | null; form: PeerForm; row: PeerRow | null; reply: string } | null;

const isNewMode = (m: { mode: string }) => m.mode === "new";

export default function PeerObservations() {
  const { tx, lang } = useT();
  const { profile } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const campus = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId));
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const { conducted, received, loading, error, reload, save, remove, reply } = usePeerObservations();
  const opts = useSetupOptions();
  const pickName = (x: { ne: string; en: string | null }) => (lang === "ne" ? x.ne : (x.en || x.ne));
  const [view, setView] = useState<View>("conducted");
  const [teachers, setTeachers] = useState<{ id: string; name: string }[]>([]);
  const [modal, setModal] = useState<Modal>(null);
  usePersistedModal("peer:form", modal, setModal, isNewMode);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const myName = profile?.full_name || profile?.email || "";
  const nameOf = useMemo(() => new Map(teachers.map((t) => [t.id, t.name])), [teachers]);

  useEffect(() => {
    if (!orgId) return;
    void loadOrgTeachers(orgId).then(setTeachers);
  }, [orgId]);

  const openNew = () => {
    const first = teachers.find((t) => t.id !== profile?.id)?.id ?? "";
    setErrs({});
    setModal({ mode: "new", id: null, form: emptyPeer(first), row: null, reply: "" });
  };

  const openRow = async (r: PeerRow, mode: "view" | "edit") => {
    const form = await loadPeerForm(r.id);
    if (!form) return toast.error(tx("अवलोकन भेटिएन।", "Observation not found."));
    setErrs({});
    setModal({ mode, id: r.id, form, row: r, reply: "" });
  };

  const openReply = (r: PeerRow) => setModal({ mode: "reply", id: r.id, form: emptyPeer(r.observedId), row: r, reply: r.reply ?? "" });

  const saveModal = async (): Promise<boolean> => {
    if (!modal) return false;
    const f = modal.form;
    const parsed = peerSchema.safeParse({ observedId: f.observedId, date: f.date, topic: f.topic, studentsCount: f.studentsCount, scores: f.scores });
    const found: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    setErrs(found);
    if (Object.keys(found).length) return false;
    setBusy(true);
    const err = await save(f, modal.id);
    setBusy(false);
    if (err) { toast.error(err); return false; }
    toast.success(tx("सेभ भयो", "Saved"));
    return true;
  };

  const sendReply = async () => {
    if (!modal?.id) return;
    const err = await reply(modal.id, modal.reply);
    if (err) toast.error(err === "empty" ? tx("उत्तर खाली छ।", "The response is empty.") : err);
    else { toast.success(tx("उत्तर पठाइयो", "Response sent")); setModal(null); }
  };

  const removeRow = async (r: PeerRow) => {
    if (!confirm(tx("यो अवलोकन मेटाउने?", "Delete this observation?"))) return;
    const err = await remove(r.id);
    if (err) toast.error(err); else toast.success(tx("मेटियो", "Deleted"));
  };

  const grade = (r: PeerRow) => gradeOf(percentOf(r.total));

  const actionsConducted = (r: PeerRow): ItemAction[] => [
    { label: tx("हेर्नुहोस्", "View"), onClick: () => void openRow(r, "view") },
    { label: tx("सम्पादन", "Edit"), onClick: () => void openRow(r, "edit") },
    { label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void removeRow(r) },
  ];
  const actionsReceived = (r: PeerRow): ItemAction[] => [
    { label: tx("हेर्नुहोस्", "View"), onClick: () => void openRow(r, "view") },
    { label: r.reply ? tx("उत्तर सम्पादन", "Edit response") : tx("उत्तर दिनुहोस्", "Respond"), onClick: () => openReply(r) },
  ];

  const list = view === "conducted" ? conducted : received;
  const actions = view === "conducted" ? actionsConducted : actionsReceived;

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="section-title">{tx("सहकर्मी शिक्षण अवलोकन", "Peer teaching observation")}</h2>
        <button type="button" className="btn" disabled={teachers.length < 2} onClick={openNew}><Plus className="h-4 w-4" aria-hidden="true" />{tx("नयाँ अवलोकन", "New observation")}</button>
      </div>
      <p className="helper">{tx("अरू शिक्षकको पाठ अवलोकन गरी सुझाव दिनुहोस्। अवलोकित शिक्षकले सुझावमा उत्तर दिन सक्छन्।", "Observe a colleague's lesson and give suggestions. The teacher observed can respond.")}</p>

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {([["conducted", tx("मैले गरेका", "Conducted by me"), conducted.length], ["received", tx("मलाई गरिएका", "Observed on me"), received.length]] as const).map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)}
            className={`border-b-2 px-3 py-2.5 text-sm font-medium ${view === k ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {label} <span className="helper num">({n})</span>
          </button>
        ))}
      </div>

      {(error) && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{error}</p></div><button type="button" onClick={() => void reload()} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button></div>}

      {loading && list.length === 0 && <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}

      {!loading && list.length === 0 && (
        <EmptyState icon={Users}
          title={view === "conducted" ? tx("अहिलेसम्म कुनै अवलोकन गरिएको छैन", "No observations conducted yet") : tx("अहिलेसम्म तपाईंको पाठ अवलोकन गरिएको छैन", "No observations on you yet")}
          hint={view === "conducted" ? tx("\"नयाँ अवलोकन\" बाट कुनै सहकर्मीको कक्षा अवलोकन गरी फारम भर्नुहोस्।", "Use \"New observation\" to observe a colleague's class and fill the form.") : tx("सहकर्मीले तपाईंको पाठ अवलोकन गरेपछि यहाँ देखिन्छ, र तपाईं उत्तर दिन सक्नुहुन्छ।", "Observations made on you appear here, and you can respond.")}
        />
      )}

      {list.length > 0 && (
        <>
          <div className="card hidden overflow-hidden p-0 md:block">
            <table className="tbl">
              <thead><tr>
                <th>{tx("मिति (BS)", "Date (BS)")}</th>
                <th>{view === "conducted" ? tx("अवलोकित शिक्षक", "Teacher observed") : tx("अवलोकनकर्ता", "Observer")}</th>
                <th>{tx("कक्षा / विषय", "Class / subject")}</th>
                <th>{tx("पाठ", "Topic")}</th>
                <th className="text-right">{tx("अंक", "Score")}</th>
                <th>{tx("ग्रेड", "Grade")}</th>
                <th className="w-12 text-right"><span className="sr-only">{tx("कार्य", "Actions")}</span></th>
              </tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} onDoubleClick={() => void openRow(r, "view")} className="cursor-pointer">
                    <td className="whitespace-nowrap num">{displayDate(r.date, datePref)}</td>
                    <td className="max-w-[10rem] truncate">{nameOf.get(view === "conducted" ? r.observedId : r.observerId) ?? "—"}</td>
                    <td className="max-w-[12rem] truncate">{r.classLevel || "—"} · {r.subject || "—"}</td>
                    <td className="max-w-xs truncate">{r.topic || "—"}</td>
                    <td className="text-right num">{r.total} / {MAX_SCORE}</td>
                    <td><span className="badge badge-neutral">{grade(r)}</span>{r.reply && <span className="badge badge-success ml-1">{tx("उत्तर", "Reply")}</span>}</td>
                    <td className="text-right"><div className="flex justify-end"><ItemMenu actions={actions(r)} /></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden">
            {list.map((r) => (
              <li key={r.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <button type="button" onClick={() => void openRow(r, "view")} className="min-w-0 flex-1 text-left">
                    <p className="helper num">{displayDate(r.date, datePref)}</p>
                    <p className="card-title truncate">{nameOf.get(view === "conducted" ? r.observedId : r.observerId) ?? "—"}</p>
                  </button>
                  <div className="flex shrink-0 items-center gap-2"><span className="badge badge-neutral num">{r.total}/{MAX_SCORE} · {grade(r)}</span><ItemMenu actions={actions(r)} /></div>
                </div>
                <p className="body-text mt-2 line-clamp-2">{r.topic || "—"}</p>
                {r.reply ? <p className="helper mt-2">{tx("उत्तर दिइएको", "Response given")}</p> : view === "received" && <p className="helper mt-2 text-amber-700">{tx("उत्तर बाँकी", "Response pending")}</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      {modal && (modal.mode === "new" || modal.mode === "edit") && (
        <RecordModal open startInEdit dirty={Boolean(modal.form.topic || modal.form.subject || modal.form.strengths || modal.form.improvements || modal.form.suggestions || modal.form.overallRemarks)}
          title={modal.mode === "new" ? tx("नयाँ सहकर्मी अवलोकन", "New peer observation") : tx("अवलोकन सम्पादन", "Edit observation")}
          breadcrumb={tx("शिक्षक विकास / सहकर्मी अवलोकन", "Teacher Growth / Peer Observation")}
          onClose={() => setModal(null)} viewContent={<div />}
          editContent={<PeerObservationForm f={modal.form} set={(nf) => setModal({ ...modal, form: nf })} teachers={teachers.filter((t) => t.id !== profile?.id)} observerName={myName} errors={errs} departments={opts.departments.map(pickName)} classes={opts.classes} subjects={opts.subjects.map(pickName)} />}
          onSave={saveModal} onCancel={() => { setModal(null); toast.info(tx("फाराम रद्द गरियो।", "Form cancelled.")); }} />
      )}

      {modal && modal.mode === "view" && modal.row && (
        <RecordModal open title={tx("सहकर्मी शिक्षण अवलोकन", "Peer teaching observation")} onClose={() => setModal(null)}
          viewContent={
            <div className="space-y-4">
              <PeerObservationPrint r={modal.row} campusName={campus ? (campus.nameEn || campus.name) : ""} campusAddress="" observerName={nameOf.get(modal.row.observerId) ?? "—"} observedName={nameOf.get(modal.row.observedId) ?? "—"} datePref={datePref} />
              <div className="print:hidden"><button type="button" className="btn" onClick={() => window.print()}>{tx("प्रिन्ट / PDF", "Print / PDF")}</button></div>
            </div>
          }
          canEdit={false} />
      )}

      {modal && modal.mode === "reply" && modal.row && (
        <RecordModal open title={tx("अवलोकनमा उत्तर", "Respond to observation")} onClose={() => setModal(null)}
          viewContent={
            <div className="space-y-4">
              <p className="helper num">{displayDate(modal.row.date, datePref)} · {modal.row.topic}</p>
              <div className="card space-y-2 p-4">
                <p className="card-title">{tx("सुझाव", "Suggestions")}</p>
                <p className="body-text whitespace-pre-wrap">{modal.row.suggestions || "—"}</p>
              </div>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-slate-700">{tx("तपाईंको उत्तर", "Your response")}</span>
                <textarea className="field min-h-24 text-base leading-relaxed md:text-sm" value={modal.reply} onChange={(e) => setModal({ ...modal, reply: e.target.value })} />
              </label>
              <div className="flex justify-end"><button type="button" className="btn" onClick={() => void sendReply()}>{tx("उत्तर पठाउनुहोस्", "Send response")}</button></div>
            </div>
          }
          canEdit={false} />
      )}
      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white md:bottom-6">{tx("सेभ हुँदैछ…", "Saving…")}</div>}
    </section>
  );
}
