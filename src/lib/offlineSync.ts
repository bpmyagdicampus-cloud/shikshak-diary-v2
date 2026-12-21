import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";

export interface OfflineQueueItem {
  id: string;
  table: string;
  action: "insert" | "update";
  payload: Record<string, unknown>;
  matchId?: string;
  label: string;
  createdAt: string;
}

export type SyncState = "online" | "offline" | "syncing";

const QUEUE_KEY = "sd_offline_sync_queue_v1";
const LAST_SYNC_KEY = "sd_offline_last_sync_v1";
const SYNC_EVENT = "sd:offline-sync-changed";

function readQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineQueueItem[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    /* storage quota */
  }
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
}

function readLastSync(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

function markSyncedNow(): void {
  try {
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
}

export function enqueueOfflineItem(item: Omit<OfflineQueueItem, "id" | "createdAt">): void {
  const next: OfflineQueueItem = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  writeQueue([...readQueue(), next]);
}

export function removeOfflineItem(id: string): void {
  writeQueue(readQueue().filter((x) => x.id !== id));
}

let syncingLock = false;

export async function flushOfflineQueue(): Promise<{ synced: number; remaining: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, remaining: readQueue().length };
  }
  if (syncingLock) {
    return { synced: 0, remaining: readQueue().length };
  }
  const items = readQueue();
  if (items.length === 0) {
    markSyncedNow();
    return { synced: 0, remaining: 0 };
  }

  syncingLock = true;
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { syncing: true } }));

  let synced = 0;
  const failed: OfflineQueueItem[] = [];

  for (const item of items) {
    try {
      if (item.action === "insert") {
        const { error } = await supabase.from(item.table).insert(item.payload);
        if (error) failed.push(item);
        else synced += 1;
      } else if (item.action === "update" && item.matchId) {
        const { error } = await supabase.from(item.table).update(item.payload).eq("id", item.matchId);
        if (error) failed.push(item);
        else synced += 1;
      }
    } catch {
      failed.push(item);
    }
  }

  writeQueue(failed);
  if (synced > 0 || failed.length === 0) {
    markSyncedNow();
  }
  syncingLock = false;
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { syncing: false } }));

  return { synced, remaining: failed.length };
}

export function useOfflineSync() {
  const [online, setOnline] = useState<boolean>(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [syncing, setSyncing] = useState(false);
  const [queue, setQueue] = useState<OfflineQueueItem[]>(readQueue);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(readLastSync);

  const syncNow = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    setSyncing(true);
    await flushOfflineQueue();
    setQueue(readQueue());
    setLastSyncedAt(readLastSync());
    setSyncing(false);
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      void syncNow();
    };
    const onOffline = () => {
      setOnline(false);
    };
    const onSyncEvt = (ev: Event) => {
      const detail = (ev as CustomEvent<{ syncing?: boolean }>).detail;
      if (typeof detail?.syncing === "boolean") setSyncing(detail.syncing);
      setQueue(readQueue());
      setLastSyncedAt(readLastSync());
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(SYNC_EVENT, onSyncEvt);

    if (typeof navigator !== "undefined" && navigator.onLine && readQueue().length > 0) {
      void syncNow();
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(SYNC_EVENT, onSyncEvt);
    };
  }, [syncNow]);

  const status: SyncState = !online ? "offline" : syncing ? "syncing" : "online";

  return {
    online,
    status,
    syncing,
    queue,
    pendingCount: queue.length,
    lastSyncedAt,
    syncNow,
    removeItem: removeOfflineItem,
  };
}
