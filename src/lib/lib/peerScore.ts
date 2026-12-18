/** सहकर्मी अवलोकन: १० मापदण्ड (१–५), जम्मा, प्रतिशत, र ग्रेड */

export const CRITERIA: { ne: string; en: string }[] = [
  { ne: "पाठ तयारी र स्पष्ट उद्देश्य", en: "Lesson preparation and clear objectives" },
  { ne: "विषयवस्तुको ज्ञान", en: "Subject matter knowledge" },
  { ne: "प्रस्तुतीकरणको स्पष्टता", en: "Clarity of presentation" },
  { ne: "शिक्षण विधि तथा प्रविधि", en: "Teaching methods and techniques" },
  { ne: "शिक्षण सामग्री र प्रविधिको प्रयोग", en: "Use of teaching materials / ICT" },
  { ne: "विद्यार्थी सहभागिता र अन्तरक्रिया", en: "Student participation and interaction" },
  { ne: "कक्षा व्यवस्थापन", en: "Classroom management" },
  { ne: "समय व्यवस्थापन", en: "Time management" },
  { ne: "प्रश्न तथा प्रतिक्रिया", en: "Questioning and feedback" },
  { ne: "पाठको निष्कर्ष र उद्देश्य प्राप्ति", en: "Lesson summary and achievement of objectives" },
];

export const MAX_SCORE = CRITERIA.length * 5;

export function totalOf(scores: number[]): number {
  return scores.reduce((s, v) => s + (Number(v) || 0), 0);
}

export function percentOf(total: number): number {
  return Math.round((total / MAX_SCORE) * 1000) / 10;
}

/** A ≥ 80%, B ≥ 60%, C ≥ 40%, D < 40% */
export function gradeOf(percent: number): "A" | "B" | "C" | "D" {
  if (percent >= 80) return "A";
  if (percent >= 60) return "B";
  if (percent >= 40) return "C";
  return "D";
}
