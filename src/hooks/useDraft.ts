import { useState } from "react";
import { useAuthStore } from "../lib/store";

/**
 * स्वचालित draft: फारम भरिँदा browser मा सेभ; Save पछि मात्र हटाइन्छ।
 * Key = प्रयोगकर्ता + फारम, ताकि अर्को प्रयोगकर्ताको draft नदेखियोस्।
 * नोट: Database मा सेभ हुँदैन; त्यो Save बटनले मात्र गर्छ।
 */

const PREFIX = "sd_draft:";
type Stored<T> = { v: T; t: number };

function keyFor(userId: string, key: string): string {
  return `${PREFIX}${userId}:${key}`;
}

function readStored<T>(k: string): Stored<T> | null {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as Stored<T>) : null;
  } catch {
    return null;
  }
}

/** लग आउट हुँदा यो प्रयोगकर्ताका सबै draft मेटाउने */
export function clearAllDrafts(userId: string | null | undefined): void {
  if (!userId) return;
  try {
    const prefix = `${PREFIX}${userId}:`;
    Object.keys(localStorage).filter((k) => k.startsWith(prefix)).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage unavailable */
  }
}

export function useDraft<T>(key: string, initial: T) {
  const userId = useAuthStore((s) => s.session?.user.id ?? "anon");
  const storageKey = keyFor(userId, key);
  const [saved] = useState<Stored<T> | null>(() => readStored<T>(storageKey));
  const [value, setValueState] = useState<T>(initial);
  const [hasDraft, setHasDraft] = useState<boolean>(!!saved);

  const setValue = (v: T) => {
    setValueState(v);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ v, t: Date.now() } satisfies Stored<T>));
    } catch {
      /* storage full or unavailable */
    }
  };

  /** Draft पुनः लोड: मान फर्काउँछ */
  const restore = (): T => {
    const v = saved?.v ?? initial;
    setValueState(v);
    setHasDraft(false);
    return v;
  };

  const discard = () => {
    try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    setHasDraft(false);
    setValueState(initial);
  };

  /** Save सफल भएपछि */
  const clear = () => {
    try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    setHasDraft(false);
  };

  /** अहिलेको storage मा draft छ कि छैन (फारम खोल्दा जाँच्न) */
  const peek = (): Stored<T> | null => readStored<T>(storageKey);

  return { value, setValue, hasDraft, savedAt: saved?.t ?? null, restore, discard, clear, peek };
}
