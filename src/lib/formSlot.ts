import { createContext } from "react";

/**
 * हरेक tab/पृष्ठको माथि एउटा "फारम स्लट"। RecordModal (नयाँ/सम्पादन फारम) यहीँ खुल्छ,
 * पृष्ठको माथि, डायरीको फारम जस्तै। फारम खुला रहँदा अर्को मेनुमा जान मिल्छ।
 */
export const FormSlotContext = createContext<HTMLElement | null>(null);
