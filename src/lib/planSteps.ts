/**
 * पाठ योजनाको शिक्षण चरण: database मा text array (हरेक लाइन = एक चरण).
 * फारममा पङ्क्ति (समय | क्रियाकलाप | सिकाइ सिद्धान्त) को रूपमा सम्पादन; भण्डारण ढाँचा उही रहन्छ।
 */
export interface StepRow { time: string; activity: string; theory: string }

const SEP = " | ";

export function parseLessonSteps(text: string): StepRow[] {
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  if (lines.length === 0) return [{ time: "", activity: "", theory: "" }];
  return lines.map((l) => {
    const [time = "", activity = "", theory = ""] = l.split(SEP.trim()).map((x) => x.trim());
    return { time, activity, theory };
  });
}

export function serializeLessonSteps(rows: StepRow[]): string {
  return rows.map((r) => [r.time, r.activity, r.theory].join(SEP)).join("\n");
}

/** Save अघि खाली पङ्क्ति हटाउने */
export function cleanSteps(text: string): string {
  return text
    .split("\n")
    .filter((l) => l.replace(/[\s|]/g, "") !== "")
    .join("\n");
}
