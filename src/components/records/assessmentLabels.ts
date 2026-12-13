import type { AssessKind } from "../../hooks/useAssessments";

/** मूल्याङ्कन प्रकार (लेबल tx बाट UI मा) */
export const KIND_LIST: AssessKind[] = ["assignment", "class_test", "quiz", "project", "presentation", "other"];

export function kindLabel(k: AssessKind, tx: (ne: string, en: string) => string): string {
  const map: Record<AssessKind, string> = {
    assignment: tx("असाइनमेन्ट", "Assignment"),
    class_test: tx("कक्षा परीक्षा", "Class test"),
    quiz: tx("क्विज", "Quiz"),
    project: tx("परियोजना", "Project"),
    presentation: tx("प्रस्तुति", "Presentation"),
    other: tx("अन्य", "Other"),
  };
  return map[k] ?? k;
}
