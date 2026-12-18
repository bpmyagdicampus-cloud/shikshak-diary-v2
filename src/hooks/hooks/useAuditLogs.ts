import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { addDays } from "../lib/calendarDays";
import type { AuditAction, AuditEntity } from "../lib/audit";

/** Audit logs (read-only): RLS ले पहुँच नियन्त्रण गर्छ; यो hook केवल पढ्छ। */

export const PAGE_SIZE = 50;

export interface AuditRow {
  id: string;
  action: AuditAction;
  entityType: AuditEntity;
  entityId: string | null;
  summary: string;
  createdAt: string;
  userName: string;
}

export interface AuditFilterState {
  /* AD ISO date (from BsDateInput) */
  from: string;
  to: string;
  action: "" | AuditAction;
}

export function useAuditLogs(filter: AuditFilterState) {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    setError(null);
    let q = supabase
      .from("audit_logs")
      .select("id,action,entity_type,entity_id,summary,created_at,user_id", { count: "exact" })
      .eq("org_id", orgId);
    if (filter.action) q = q.eq("action", filter.action);
    if (filter.from) q = q.gte("created_at", new Date(`${filter.from}T00:00:00`).toISOString());
    if (filter.to) q = q.lt("created_at", new Date(`${addDays(filter.to, 1)}T00:00:00`).toISOString());
    const res = await q.order("created_at", { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (res.error) {
      setError(res.error.message);
      setLoading(false);
      return;
    }
    const base = asRows<{ id: string; action: AuditAction; entity_type: AuditEntity; entity_id: string | null; summary: string; created_at: string; user_id: string }>(res.data);
    const ids = [...new Set(base.map((r) => r.user_id))];
    const names = new Map<string, string>();
    if (ids.length) {
      const pr = await supabase.from("profiles").select("id,full_name,email").in("id", ids);
      asRows<{ id: string; full_name: string; email: string }>(pr.data).forEach((p) => names.set(p.id, p.full_name || p.email));
    }
    setRows(
      base.map((r) => ({
        id: r.id, action: r.action, entityType: r.entity_type, entityId: r.entity_id, summary: r.summary,
        createdAt: r.created_at, userName: names.get(r.user_id) ?? "—",
      }))
    );
    setTotal(res.count ?? 0);
    setLoading(false);
  }, [orgId, filter.action, filter.from, filter.to, page]);

  useEffect(() => {
    void load();
  }, [load]);

  // फिल्टर बदलिँदा पहिलो पृष्ठमा
  useEffect(() => {
    setPage(0);
  }, [filter.action, filter.from, filter.to]);

  return { rows, total, page, setPage, loading, error, reload: load, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}
