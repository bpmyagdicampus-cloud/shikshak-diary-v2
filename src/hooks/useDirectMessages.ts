import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { useAuth } from "../lib/auth";

export interface ChatUser {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  role: string;
  orgId?: string;
  campusName?: string;
}

export interface DirectMessage {
  id: string;
  org_id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

/**
 * क्याम्पस भित्रका युजर सूची, लाइभ अनलाइन स्थिति (Supabase Presence) र १-टू-१ म्यासेज हुक
 */
export function useDirectMessages() {
  const { can } = useAuth();
  const isSuper = !!can.superAdmin;
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? "");

  const [users, setUsers] = useState<ChatUser[]>([]);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!userId || (!orgId && !isSuper)) return;
    let memQuery = supabase
      .from("memberships")
      .select("user_id,role,org_id,is_active")
      .eq("is_active", true);
    if (!isSuper) memQuery = memQuery.eq("org_id", orgId);

    const [memRes, orgRes] = await Promise.all([
      memQuery,
      isSuper ? supabase.from("organizations").select("id,name") : Promise.resolve({ data: [] }),
    ]);

    const orgMap = new Map<string, string>();
    asRows<{ id: string; name: string }>(orgRes.data).forEach((o) => orgMap.set(o.id, o.name));

    const memRows = asRows<{ user_id: string; role: string; org_id: string; is_active: boolean }>(memRes.data);
    const metaMap = new Map<string, { role: string; orgId: string }>();
    memRows.forEach((m) => {
      if (m.user_id && m.user_id !== userId) {
        if (!metaMap.has(m.user_id)) metaMap.set(m.user_id, { role: m.role, orgId: m.org_id });
      }
    });

    const ids = Array.from(metaMap.keys());
    if (ids.length === 0) {
      setUsers([]);
      return;
    }

    const profRes = await supabase
      .from("profiles")
      .select("id,full_name,email,avatar_url")
      .in("id", ids);

    const profRows = asRows<{ id: string; full_name: string | null; email: string | null; avatar_url: string | null }>(profRes.data);
    const profMap = new Map(profRows.map((p) => [p.id, p]));

    const list: ChatUser[] = ids.map((id) => {
      const p = profMap.get(id);
      const meta = metaMap.get(id)!;
      return {
        id,
        fullName: p?.full_name?.trim() || p?.email?.trim() || "User",
        email: p?.email?.trim() || "",
        avatarUrl: p?.avatar_url ?? null,
        role: meta.role,
        orgId: meta.orgId,
        campusName: isSuper ? (orgMap.get(meta.orgId) ?? "") : undefined,
      };
    });
    list.sort((a, b) => a.fullName.localeCompare(b.fullName));
    setUsers(list);
  }, [orgId, userId, isSuper]);

  const loadMessages = useCallback(async () => {
    if (!orgId || !userId) return;
    setLoading(true);
    let q = supabase
      .from("direct_messages")
      .select("id,org_id,sender_id,recipient_id,body,read_at,created_at")
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`);
    if (!isSuper && orgId) q = q.eq("org_id", orgId);
    const res = await q
      .order("created_at", { ascending: true })
      .limit(500);
    setLoading(false);

    if (res.error) {
      if (/direct_messages|does not exist|42P01/i.test(res.error.message)) {
        setTableMissing(true);
      }
      return;
    }
    setTableMissing(false);
    setMessages(asRows<DirectMessage>(res.data));
  }, [orgId, userId, isSuper]);

  useEffect(() => {
    void loadUsers();
    void loadMessages();
  }, [loadUsers, loadMessages]);

  // लाइभ अनलाइन उपस्थिति (Realtime Presence) + लाइभ म्यासेज (Postgres Changes)
  useEffect(() => {
    if (!orgId || !userId) return;

    const channel = supabase.channel(`campus-dm:${orgId}`, {
      config: { presence: { key: userId } },
    });

    const syncPresence = () => {
      const state = channel.presenceState();
      const next = new Set<string>(Object.keys(state));
      setOnlineIds(next);
    };

    channel
      .on("presence", { event: "sync" }, syncPresence)
      .on("presence", { event: "join" }, syncPresence)
      .on("presence", { event: "leave" }, syncPresence)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "direct_messages",
          filter: `org_id=eq.${orgId}`,
        },
        (payload) => {
          const row = payload.new as DirectMessage;
          if (row.sender_id !== userId && row.recipient_id !== userId) return;
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "direct_messages",
          filter: `org_id=eq.${orgId}`,
        },
        (payload) => {
          const row = payload.new as DirectMessage;
          if (row.sender_id !== userId && row.recipient_id !== userId) return;
          setMessages((prev) => prev.map((m) => (m.id === row.id ? row : m)));
        }
      )
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ user_id: userId, online_at: new Date().toISOString() });
        }
      });

    // ब्याकअप रिफ्रेस (३० सेकेन्डमा)
    const timer = window.setInterval(() => {
      void loadMessages();
    }, 30_000);

    return () => {
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [orgId, userId, loadMessages]);

  const unreadByPeer = useMemo(() => {
    const map = new Map<string, number>();
    messages.forEach((m) => {
      if (m.recipient_id === userId && !m.read_at) {
        map.set(m.sender_id, (map.get(m.sender_id) ?? 0) + 1);
      }
    });
    return map;
  }, [messages, userId]);

  const unreadCount = useMemo(() => {
    let total = 0;
    unreadByPeer.forEach((c) => { total += c; });
    return total;
  }, [unreadByPeer]);

  const lastByPeer = useMemo(() => {
    const map = new Map<string, DirectMessage>();
    messages.forEach((m) => {
      const peer = m.sender_id === userId ? m.recipient_id : m.sender_id;
      map.set(peer, m);
    });
    return map;
  }, [messages, userId]);

  const sendMessage = useCallback(
    async (recipientId: string, body: string): Promise<string | null> => {
      const text = body.trim();
      if (!userId || !recipientId || !text) return null;
      const targetUser = users.find((u) => u.id === recipientId);
      const targetOrgId = isSuper ? (targetUser?.orgId || orgId) : orgId;
      if (!targetOrgId) return null;
      const res = await supabase
        .from("direct_messages")
        .insert({
          org_id: targetOrgId,
          sender_id: userId,
          recipient_id: recipientId,
          body: text,
        })
        .select("id,org_id,sender_id,recipient_id,body,read_at,created_at")
        .single();
      if (res.error) return res.error.message;
      const inserted = res.data as DirectMessage;
      setMessages((prev) => (prev.some((m) => m.id === inserted.id) ? prev : [...prev, inserted]));
      return null;
    },
    [orgId, userId, isSuper, users]
  );

  const markThreadRead = useCallback(
    async (peerId: string) => {
      if (!orgId || !userId || !peerId) return;
      const hasUnread = messages.some((m) => m.sender_id === peerId && m.recipient_id === userId && !m.read_at);
      if (!hasUnread) return;
      const now = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) => (m.sender_id === peerId && m.recipient_id === userId && !m.read_at ? { ...m, read_at: now } : m))
      );
      await supabase
        .from("direct_messages")
        .update({ read_at: now })
        .eq("org_id", orgId)
        .eq("sender_id", peerId)
        .eq("recipient_id", userId)
        .is("read_at", null);
    },
    [orgId, userId, messages]
  );

  return {
    userId,
    users,
    messages,
    onlineIds,
    unreadCount,
    unreadByPeer,
    lastByPeer,
    loading,
    tableMissing,
    sendMessage,
    markThreadRead,
    reload: () => {
      void loadUsers();
      void loadMessages();
    },
  };
}
