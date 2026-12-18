import { useEffect, useRef } from "react";
import { useAuthStore } from "../lib/store";

/**
 * खुला "नयाँ" फारमको अवस्था (खुला रहेको + भरिएको डाटा) browser मा सुरक्षित राख्छ।
 * - पृष्ठ रिफ्रेस भए पनि फारम त्यही अवस्थामा फेरि खुल्छ।
 * - Save वा Cancel गरेपछि (फारम बन्द हुँदा) मेटिन्छ।
 * - केवल नयाँ प्रविष्टिका लागि (isNew); सम्पादन मोड सुरक्षित गरिँदैन।
 * - Key = प्रयोगकर्ता + फारम; लग आउट हुँदा clearAllDrafts ले हटाउँछ।
 */
const PREFIX = "sd_draft:";

export function usePersistedModal<T>(key: string, value: T | null, setValue: (v: T | null) => void, isNew: (v: T) => boolean): void {
  const userId = useAuthStore((s) => s.session?.user.id ?? "anon");
  const storageKey = `${PREFIX}${userId}:${key}`;
  const wasOpen = useRef(false);
  const restored = useRef(false);

  // पृष्ठ खुल्दा: सुरक्षित फारम भए फेरि खोल्ने
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { v: T };
        if (saved?.v) {
          wasOpen.current = true;
          setValue(saved.v);
        }
      }
    } catch {
      /* storage unavailable */
    }
  }, [storageKey, setValue]);

  // फारम खुला हुँदा सुरक्षित गर्ने; बन्द हुँदा मेटाउने
  useEffect(() => {
    try {
      if (value && isNew(value)) {
        wasOpen.current = true;
        localStorage.setItem(storageKey, JSON.stringify({ v: value, t: Date.now() }));
      } else if (!value && wasOpen.current) {
        wasOpen.current = false;
        localStorage.removeItem(storageKey);
      }
    } catch {
      /* storage full or unavailable */
    }
  }, [value, storageKey, isNew]);
}
