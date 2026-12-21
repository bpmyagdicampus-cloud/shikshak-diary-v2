import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Search,
  Send,
  ArrowLeft,
  MessageCircle,
  Check,
  CheckCheck,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useT } from "../../lib/i18n";
import type { ChatUser, DirectMessage } from "../../hooks/useDirectMessages";

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  users: ChatUser[];
  messages: DirectMessage[];
  onlineIds: Set<string>;
  unreadByPeer: Map<string, number>;
  lastByPeer: Map<string, DirectMessage>;
  tableMissing: boolean;
  onSend: (recipientId: string, body: string) => Promise<string | null>;
  onMarkRead: (peerId: string) => Promise<void>;
}

function formatShortTime(iso: string): string {
  try {
    const d = new Date(iso);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) {
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString([], { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "U"
  );
}

/**
 * क्याम्पस भित्रका युजर खोजेर १-टू-१ म्यासेज गर्ने र हेर्ने मोडल (लाइभ अनलाइन हरियो संकेत सहित)
 */
export default function MessagesModal(p: Props) {
  const { tx } = useT();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const roleText = (r: string) => {
    if (r === "campus_admin") return tx("एडमिन", "Admin");
    if (r === "department_head") return tx("विभागीय प्रमुख", "HOD");
    if (r === "student") return tx("विद्यार्थी", "Student");
    return tx("शिक्षक", "Teacher");
  };

  // युजर सूची: नपढिएको म्यासेज > अनलाइन > पछिल्लो म्यासेज > नामअनुसार क्रमबद्ध
  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = p.users.filter((u) => {
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) || (u.campusName ?? "").toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const ua = p.unreadByPeer.get(a.id) ?? 0;
      const ub = p.unreadByPeer.get(b.id) ?? 0;
      if (ua !== ub) return ub - ua;
      const oa = p.onlineIds.has(a.id) ? 1 : 0;
      const ob = p.onlineIds.has(b.id) ? 1 : 0;
      if (oa !== ob) return ob - oa;
      const la = p.lastByPeer.get(a.id)?.created_at ?? "";
      const lb = p.lastByPeer.get(b.id)?.created_at ?? "";
      if (la !== lb) return lb.localeCompare(la);
      return a.fullName.localeCompare(b.fullName);
    });
  }, [p.users, search, p.unreadByPeer, p.onlineIds, p.lastByPeer]);

  const selectedUser = useMemo(
    () => p.users.find((u) => u.id === selectedId) ?? null,
    [p.users, selectedId]
  );

  const threadMessages = useMemo(() => {
    if (!selectedId) return [];
    return p.messages.filter(
      (m) =>
        (m.sender_id === p.userId && m.recipient_id === selectedId) ||
        (m.sender_id === selectedId && m.recipient_id === p.userId)
    );
  }, [p.messages, p.userId, selectedId]);

  const onlineUserCount = useMemo(
    () => p.users.filter((u) => p.onlineIds.has(u.id)).length,
    [p.users, p.onlineIds]
  );

  // छानिएको युजरको नपढिएको म्यासेज तुरुन्तै read मार्क गर्ने
  useEffect(() => {
    if (p.open && selectedId) {
      void p.onMarkRead(selectedId);
    }
  }, [p.open, selectedId, threadMessages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // नयाँ म्यासेज आउँदा तल स्क्रोल गर्ने
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [threadMessages.length, selectedId]);

  useEffect(() => {
    if (!p.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") p.onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [p.open, p.onClose]);

  if (!p.open || typeof document === "undefined") return null;

  const handleSend = async () => {
    if (!selectedId || !draft.trim() || sending) return;
    const text = draft.trim();
    setSending(true);
    const err = await p.onSend(selectedId, text);
    setSending(false);
    if (err) {
      toast.error(err);
      return;
    }
    setDraft("");
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-2 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tx("म्यासेजहरू", "Messages")}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) p.onClose();
      }}
    >
      <div className="flex h-[min(86vh,42rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* शीर्ष पट्टी */}
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold sm:text-base">{tx("म्यासेजहरू", "Messages")}</h2>
              <p className="flex items-center gap-1.5 text-[11px] text-indigo-100">
                <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                {tx(`अहिले अनलाइन: ${onlineUserCount}`, `Online now: ${onlineUserCount}`)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={p.onClose}
            aria-label={tx("बन्द गर्नुहोस्", "Close")}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {p.tableMissing && (
          <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {tx("म्यासेज पठाउन Supabase मा v30 direct_messages SQL माइग्रेसन रन गर्नुहोस्।", "Please run the v30 direct_messages SQL migration in Supabase to enable messaging.")}
            </span>
          </div>
        )}

        {/* मुख्य २-भाग क्षेत्र (मोबाइलमा सूची वा च्याट; डेस्कटपमा दुवै सँगै) */}
        <div className="grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-[17.5rem_1fr]">
          {/* बायाँ: युजर खोज र सूची */}
          <div
            className={`flex min-h-0 flex-col border-r border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40 ${
              selectedUser ? "hidden sm:flex" : "flex"
            }`}
          >
            <div className="border-b border-slate-200 p-2.5 dark:border-slate-800">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={tx("युजर खोज्नुहोस्…", "Search users…")}
                  className="field min-h-[36px] h-9 pl-8 text-xs"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/80">
              {filteredUsers.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {tx("कुनै युजर भेटिएन।", "No users found.")}
                </p>
              ) : (
                filteredUsers.map((u) => {
                  const isOnline = p.onlineIds.has(u.id);
                  const unread = p.unreadByPeer.get(u.id) ?? 0;
                  const last = p.lastByPeer.get(u.id);
                  const active = u.id === selectedId;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setSelectedId(u.id)}
                      className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "bg-indigo-50 dark:bg-indigo-950/60"
                          : "hover:bg-white dark:hover:bg-slate-900"
                      }`}
                    >
                      <div className="relative shrink-0">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                        ) : (
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
                            {initialsOf(u.fullName)}
                          </span>
                        )}
                        {isOnline && (
                          <span
                            title={tx("अनलाइन", "Online")}
                            className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {u.fullName}
                          </p>
                          {last && (
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {formatShortTime(last.created_at)}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1.5">
                          <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {last ? last.body : [roleText(u.role), u.campusName].filter(Boolean).join(" · ")}
                          </p>
                          <div className="flex shrink-0 items-center gap-1">
                            {isOnline && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                                {tx("अनलाइन", "Online")}
                              </span>
                            )}
                            {unread > 0 && (
                              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                                {unread}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* दायाँ: चयन गरिएको युजरसँगको कुराकानी */}
          <div className={`flex min-h-0 flex-col bg-white dark:bg-slate-900 ${selectedUser ? "flex" : "hidden sm:flex"}`}>
            {!selectedUser ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-slate-400">
                <MessageCircle className="h-10 w-10 opacity-40" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  {tx("कुराकानी सुरु गर्न बायाँबाट युजर छान्नुहोस्", "Select a user from the list to start messaging")}
                </p>
              </div>
            ) : (
              <>
                {/* च्याट हेडर */}
                <div className="flex items-center gap-2.5 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedId("")}
                    aria-label={tx("पछाडि", "Back")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 sm:hidden dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <div className="relative shrink-0">
                    {selectedUser.avatarUrl ? (
                      <img src={selectedUser.avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
                        {initialsOf(selectedUser.fullName)}
                      </span>
                    )}
                    {p.onlineIds.has(selectedUser.id) && (
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {selectedUser.fullName}
                    </p>
                    <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{roleText(selectedUser.role)}</span>
                      <span>·</span>
                      {p.onlineIds.has(selectedUser.id) ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                          {tx("अनलाइन", "Online")}
                        </span>
                      ) : (
                        <span>{tx("अफलाइन", "Offline")}</span>
                      )}
                    </p>
                  </div>
                </div>

                {/* म्यासेज सूची */}
                <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/50 p-3.5 dark:bg-slate-950/30">
                  {threadMessages.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      {tx("अहिलेसम्म कुनै म्यासेज छैन। तलबाट पहिलो म्यासेज पठाउनुहोस्।", "No messages yet. Send the first message below.")}
                    </p>
                  ) : (
                    threadMessages.map((m) => {
                      const mine = m.sender_id === p.userId;
                      return (
                        <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs sm:text-[13px] ${
                              mine
                                ? "rounded-br-sm bg-indigo-600 text-white"
                                : "rounded-bl-sm border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{m.body}</p>
                            <div
                              className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                                mine ? "text-indigo-100/90" : "text-slate-400"
                              }`}
                            >
                              <span>{formatShortTime(m.created_at)}</span>
                              {mine &&
                                (m.read_at ? (
                                  <CheckCheck className="h-3 w-3 text-emerald-300" aria-hidden="true" />
                                ) : (
                                  <Check className="h-3 w-3 opacity-80" aria-hidden="true" />
                                ))}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                {/* म्यासेज लेख्ने र पठाउने बक्स */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={tx("म्यासेज लेख्नुहोस्…", "Type a message…")}
                    disabled={sending || p.tableMissing}
                    className="field min-h-[38px] h-10 flex-1 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending || p.tableMissing}
                    className="btn min-h-[38px] h-10 shrink-0 px-3.5 text-xs"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{tx("पठाउनुहोस्", "Send")}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
