import { RowActions } from "@/components/app/RowActions";
import { confirmEditedSave, useEditScroll } from "@/components/app/editing";
import { EntryDetails } from "@/components/app/EntryDetails";
import { useCallback, useEffect, useState } from "react";
import * as N from "@/lib/data/notices";
import { Switch } from "@/components/ui/switch";
import * as C from "@/lib/campus";
import {
  AUDIENCE_META,
  NOTICE_META,
  REPEAT_META,
  NoticeDialog,
  audienceText,
  noticeMeta,
  type NoticeAudience,
  type NoticeRepeat,
  type NoticeType,
  type PopupNotice,
} from "./GlobalNoticeModal";

const errText = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as any).message) : String(e);


export function PopupNoticeAdmin({ userId }: { userId?: string | null }) {
  const [viewed, setViewed] = useState<PopupNotice | null>(null);
  const [items, setItems] = useState<PopupNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");
  const lk = C.useLookup();
  const [preview, setPreview] = useState(false);
  const [form, setForm] = useState({
    title: "",
    content: "",
    type: "general" as NoticeType,
    active: true,
    audience: "all" as NoticeAudience,
    deptIds: [] as string[],
    repeat: "once" as NoticeRepeat,
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const editRef = useEditScroll(editingId);

  const load = useCallback(async () => {
    const { data, error } = await N.selectAllNotices();
    if (error) setErr(errText(error));
    else {
      setItems((data ?? []) as PopupNotice[]);
      setErr("");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setForm({ title: "", content: "", type: "general", active: true, audience: "all", deptIds: [], repeat: "once" });
    setEditingId(null);
  };

  const startEdit = (n: PopupNotice) => {
    setOk("");
    setErr("");
    setEditingId(n.id);
    setForm({
      title: n.title,
      content: n.content,
      type: n.notice_type,
      active: n.is_active,
      audience: n.audience ?? "all",
      deptIds: n.department_ids ?? [],
      repeat: n.show_mode ?? "once",
    });
    document.getElementById("popup-notice-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const publish = async () => {
    if (!confirmEditedSave(editingId)) return;
    setOk("");
    if (!form.title.trim() || !form.content.trim()) {
      setErr("शीर्षक र सामग्री दुवै आवश्यक छ (Title and content are required).");
      return;
    }
    if (form.audience === "department" && !form.deptIds.length) {
      setErr("कम्तीमा एउटा विभाग छान्नुहोस् (Select at least one department).");
      return;
    }
    setBusy(true);
    const base = {
      title: form.title.trim(),
      content: form.content.trim(),
      notice_type: form.type,
      is_active: form.active,
    };
    const payload = {
      ...base,
      audience: form.audience,
      department_ids: form.audience === "department" ? form.deptIds : [],
      show_mode: form.repeat,
    };
    const save = (p: Record<string, any>) =>
      editingId ? N.updateNotice(editingId, p) : N.insertNotice({ ...p, created_by: userId ?? null });
    let { error } = await save(payload);
    const missingColumn = !!error && /audience|department_ids|show_mode/i.test(errText(error));
    // Until docs/popup_notices_audience.sql is run, a plain notice (for everyone, once) can still be saved the old way.
    if (missingColumn && form.audience === "all" && form.repeat === "once") ({ error } = await save(base));
    setBusy(false);
    if (error) {
      return setErr(
        missingColumn
          ? "विभाग/विद्यार्थी/दोहोरिने तरिका प्रयोग गर्न पहिले Supabase SQL Editor मा docs/popup_notices_audience.sql चलाउनुहोस्। (Run that SQL file first.)"
          : errText(error),
      );
    }
    setOk(editingId ? "✅ सूचना अपडेट भयो।" : "✅ सूचना प्रकाशित भयो।");
    resetForm();
    await load();
  };

  const toggle = async (n: PopupNotice, next: boolean) => {
    setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, is_active: next } : x))); // optimistic
    const { error } = await N.setNoticeActive(n.id, next);
    if (error) setErr(errText(error));
    await load();
  };

  const remove = async (n: PopupNotice) => {
    if (!confirm(`"${n.title}" मेट्ने? (Delete this notice?)`)) return;
    const { error } = await N.deleteNotice(n.id);
    if (error) return setErr(errText(error));
    await load();
  };

  return (
    <section className="panel mb-4" id="popup-notice-form">
      <h2 className="text-lg font-bold">Popup Notice</h2>
      <p className="mb-3 text-xs text-muted-foreground">
        सक्रिय सूचना लगइन गरेपछि, छानिएका प्रयोगकर्तालाई (सबै / निश्चित विभाग / विद्यार्थी) स्क्रिनको बीचमा एक पटक देखिन्छ।
        कति पटक देखाउने भन्ने पनि छान्न मिल्छ (एक पटक / दिनमा एक पटक / हरेक पटक)। एप खोलेरै राखेका प्रयोगकर्ताले करिब ५ मिनेटमा
        वा एपमा फर्किँदा नयाँ सूचना पाउँछन्। यो सूचना गोप्य कुरा राख्ने ठाउँ होइन।
      </p>

      {err && (
        <div className="mb-3 rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-sm text-destructive">
          {err}
        </div>
      )}
      {ok && <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-sm">{ok}</div>}

      <div ref={editRef} className="scroll-mt-24 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="lbl">शीर्षक · Title</label>
          <input
            className="field"
            value={form.title}
            maxLength={150}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="lbl">सामग्री · Content</label>
          <textarea
            className="field min-h-28"
            value={form.content}
            onChange={(e) => setForm({ ...form, content: e.target.value })}
          />
        </div>
        <div>
          <label className="lbl">प्रकार · Type</label>
          <select
            className="field"
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value as NoticeType })}
          >
            <option value="general">📢 सामान्य</option>
            <option value="urgent">🚨 जरुरी</option>
            <option value="holiday">🏖️ बिदा सम्बन्धी</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="lbl">कसलाई देखाउने · Audience</label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(AUDIENCE_META) as NoticeAudience[]).map((a) => (
              <label
                key={a}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm font-semibold ${
                  form.audience === a ? "border-primary bg-primary/10 text-primary" : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name="notice-audience"
                  className="h-4 w-4"
                  checked={form.audience === a}
                  onChange={() => setForm({ ...form, audience: a })}
                />
                <span aria-hidden="true">{AUDIENCE_META[a].icon}</span> {AUDIENCE_META[a].label}
              </label>
            ))}
          </div>
          {form.audience === "department" && (
            <div className="mt-2 rounded-lg border border-border p-2.5">
              <div className="mb-1.5 text-xs font-semibold text-muted-foreground">
                विभाग छान्नुहोस् (एक वा बढी) · शिक्षकको प्रोफाइलमा भएको विभाग वा विभागीय प्रमुख अनुसार मिल्छ
              </div>
              {!lk.departments.length ? (
                <p className="text-xs text-muted-foreground">
                  {lk.failed ? "विभाग सूची लोड भएन।" : "विभाग लोड हुँदै… वा Setup मा विभाग थपिएको छैन।"}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {lk.departments.map((d) => {
                    const on = form.deptIds.includes(d.id);
                    return (
                      <label
                        key={d.id}
                        className={`flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                          on ? "border-primary bg-primary/10 text-primary" : "border-border"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4"
                          checked={on}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              deptIds: e.target.checked
                                ? [...form.deptIds, d.id]
                                : form.deptIds.filter((x) => x !== d.id),
                            })
                          }
                        />
                        {d.name}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        <div className="sm:col-span-2">
          <label className="lbl">कति पटक देखाउने · How often</label>
          <div className="grid gap-2 sm:grid-cols-3">
            {(Object.keys(REPEAT_META) as NoticeRepeat[]).map((r) => (
              <label
                key={r}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${
                  form.repeat === r ? "border-primary bg-primary/10" : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name="notice-repeat"
                  className="mt-0.5 h-4 w-4"
                  checked={form.repeat === r}
                  onChange={() => setForm({ ...form, repeat: r })}
                />
                <span>
                  <span className="block font-semibold">
                    <span aria-hidden="true">{REPEAT_META[r].icon}</span> {REPEAT_META[r].label}
                  </span>
                  <span className="block text-xs text-muted-foreground">{REPEAT_META[r].hint}</span>
                </span>
              </label>
            ))}
          </div>
          {form.repeat === "always" && (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              सावधान: यो सूचना सक्रिय रहुन्जेल प्रयोगकर्ताले एप खोल्दा/रिफ्रेस गर्दा हरेक पटक देख्छन्। काम सकिएपछि निष्क्रिय गर्न नबिर्सनुहोस्।
            </p>
          )}
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
          सक्रिय (is_active)
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn" disabled={busy} onClick={publish}>
          {busy ? "सेभ हुँदै…" : editingId ? "💾 अपडेट गर्नुहोस्" : "📤 प्रकाशित गर्नुहोस्"}
        </button>
        <button
          type="button"
          className="btn-soft"
          disabled={!form.title.trim() && !form.content.trim()}
          onClick={() => setPreview(true)}
        >
          👁 पूर्वावलोकन
        </button>
        {editingId && (
          <button type="button" className="btn-soft" onClick={() => { resetForm(); setErr(""); }}>
            ✕ रद्द गर्नुहोस्
          </button>
        )}
      </div>

      <NoticeDialog
        open={preview}
        onClose={() => setPreview(false)}
        notice={{
          title: form.title.trim() || "(शीर्षक)",
          content: form.content.trim() || "(सामग्री)",
          notice_type: form.type,
          created_at: new Date().toISOString(),
        }}
        audience={audienceText({ audience: form.audience, department_ids: form.deptIds }, lk.departments)}
      />

      <h3 className="mb-2 mt-5 text-sm font-bold">Existing notices</h3>
      {loading ? (
        <p className="text-xs text-muted-foreground">लोड हुँदै…</p>
      ) : !items.length ? (
        <p className="text-xs text-muted-foreground">कुनै सूचना छैन।</p>
      ) : (
        <ul className="space-y-2">
          <EntryDetails title={viewed?.title || "सूचना"} open={!!viewed} onClose={() => setViewed(null)}><div className="whitespace-pre-wrap break-words">{viewed?.content}</div></EntryDetails>
          {items.map((n) => {
            const m = noticeMeta(n.notice_type);
            return (
              <li
                key={n.id}
                className={`grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg border p-3 ${
                  editingId === n.id ? "border-primary bg-primary/5" : "border-border"
                } ${n.is_active ? "" : "opacity-60"}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${m.badge}`}>
                      {m.icon} {NOTICE_META[n.notice_type]?.label ?? m.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        n.is_active ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {n.is_active ? "Active" : "Inactive"}
                    </span>
                    <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-semibold">
                      {audienceText(n, lk.departments)}
                    </span>
                    {n.show_mode && n.show_mode !== "once" && (
                      <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-semibold">
                        {REPEAT_META[n.show_mode]?.icon} {REPEAT_META[n.show_mode]?.label.split(" (")[0]}
                      </span>
                    )}
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(n.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-semibold">{n.title}</div>
                </div>
                <Switch
                  checked={n.is_active}
                  onCheckedChange={(v) => void toggle(n, v)}
                  aria-label="Toggle active"
                />
                <RowActions onView={() => setViewed(n)} onEdit={() => startEdit(n)} onDelete={() => void remove(n)} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
